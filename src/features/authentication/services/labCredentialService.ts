import { ApiError, toApiError } from "../../../shared/services/ApiError.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";
import {
  apiKeyHeaders,
  basicAuthHeaders,
  bearerHeaders,
} from "../../../shared/services/authHeaders.ts";

export const DEFAULT_LAB_PASSWORD = "password";
export const DEFAULT_OAUTH_CLIENT_ID = "lab-client";
export const DEFAULT_OAUTH_CLIENT_SECRET = "lab-secret";
import { sessionHeaders } from "./sessionHeaders.ts";

/** La password default falló: hay que pedirle al usuario la real. */
export class MissingPasswordError extends Error {
  constructor(message = "Credenciales del test user incorrectas") {
    super(message);
    this.name = "MissingPasswordError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Respuesta OAuth con shape inesperado (no es problema de password). */
export class OAuthShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OAuthShapeError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/** Respuesta del /auth/api-key/login con shape inesperado. */
export class ApiKeyShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApiKeyShapeError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export interface LabCredential {
  headers: Record<string, string>;
  email: string;
  /** Secret en claro, para revocar después. */
  secret: string;
  /** Origen: para debug/UI. */
  source: "api-key" | "jwt" | "oauth" | "basic";
}

export interface LabCredentialContext {
  mechanism: "api_key" | "basic" | "jwt" | "oauth";
  testUserId: string;
  testUserEmail: string;
  /** Password a probar. Si es undefined, se usa DEFAULT_LAB_PASSWORD. */
  password?: string;
  oauthClient?: { client_id: string; client_secret: string };
}

export const labCredentialService = {
  async generate(
    context: LabCredentialContext,
    signal: AbortSignal,
  ): Promise<LabCredential> {
    const password = context.password ?? DEFAULT_LAB_PASSWORD;
    switch (context.mechanism) {
      case "api_key":
        return generateApiKey(context, password, signal);
      case "basic":
        return generateBasic(context, password, signal);
      case "jwt":
        return generateJwt(context, password, signal);
      case "oauth":
        return generateOAuth(context, password, signal);
    }
  },
};

async function generateApiKey(
  context: LabCredentialContext,
  _password: string,
  signal: AbortSignal,
): Promise<LabCredential> {
  try {
    const { data } = await httpClient.post<{ key: unknown; plain?: unknown }>(
      "/auth/api-key/issue",
      { user_id: Number(context.testUserId), label: `auto-${Date.now()}` },
      { headers: sessionHeaders(), signal },
    );
    if (typeof data.plain !== "string" || data.plain.length === 0) {
      throw new ApiKeyShapeError(
        "/auth/api-key/issue devolvió un plain inválido. Campos: " +
          Object.keys(data).join(", "),
      );
    }
    return {
      headers: apiKeyHeaders(data.plain),
      email: context.testUserEmail,
      secret: data.plain,
      source: "api-key",
    };
  } catch (error) {
    if (error instanceof ApiKeyShapeError) throw error;
    throw toApiError(error, "No se pudo emitir la API Key automática");
  }
}

async function generateBasic(
  context: LabCredentialContext,
  password: string,
  signal: AbortSignal,
): Promise<LabCredential> {
  const headers = basicAuthHeaders(context.testUserEmail, password);
  // Verificar credencial: GET /users/me con Basic headers
  try {
    const response = await httpClient.get<unknown>("/users/me", {
      headers,
      signal,
      validateStatus: () => true,
    });
    if (response.status === 401) throw new MissingPasswordError();
    if (response.status >= 400) {
      throw new ApiError(`Verificación Basic respondió ${response.status}`, {
        status: response.status,
      });
    }
    return {
      headers,
      email: context.testUserEmail,
      secret: password,
      source: "basic",
    };
  } catch (error) {
    if (error instanceof MissingPasswordError) throw error;
    throw toApiError(error, "No se pudo verificar la credencial Basic");
  }
}

async function generateJwt(
  context: LabCredentialContext,
  password: string,
  signal: AbortSignal,
): Promise<LabCredential> {
  try {
    const response = await httpClient.post<{ token: string }>(
      "/auth/jwt/login",
      { email: context.testUserEmail, password },
      { signal, validateStatus: () => true },
    );
    if (response.status === 401) throw new MissingPasswordError();
    if (response.status >= 400) {
      throw new ApiError(`JWT login respondió ${response.status}`, {
        status: response.status,
      });
    }
    return {
      headers: bearerHeaders(response.data.token, "jwt"),
      email: context.testUserEmail,
      secret: response.data.token,
      source: "jwt",
    };
  } catch (error) {
    if (error instanceof MissingPasswordError) throw error;
    throw toApiError(error, "No se pudo generar el JWT automático");
  }
}

async function generateOAuth(
  context: LabCredentialContext,
  password: string,
  signal: AbortSignal,
): Promise<LabCredential> {
  const client = context.oauthClient ?? {
    client_id: DEFAULT_OAUTH_CLIENT_ID,
    client_secret: DEFAULT_OAUTH_CLIENT_SECRET,
  };
  try {
    const response = await httpClient.post<{ access_token: string }>(
      "/auth/oauth/token",
      {
        grant_type: "password",
        client_id: client.client_id,
        client_secret: client.client_secret,
        username: context.testUserEmail,
        password,
      },
      { signal, validateStatus: () => true },
    );
    if (response.status === 200) {
      return {
        headers: bearerHeaders(response.data.access_token, "oauth"),
        email: context.testUserEmail,
        secret: response.data.access_token,
        source: "oauth",
      };
    }
    // 400 invalid_grant → password incorrecta → prompt
    const data = response.data as unknown;
    const isInvalidGrant =
      response.status === 400 &&
      typeof data === "object" &&
      data !== null &&
      "error" in data &&
      (data as { error: unknown }).error === "invalid_grant";
    if (isInvalidGrant) throw new MissingPasswordError();
    throw new OAuthShapeError(
      `Respuesta inesperada de OAuth token: ${response.status} ${JSON.stringify(data)}`,
    );
  } catch (error) {
    if (
      error instanceof MissingPasswordError ||
      error instanceof OAuthShapeError
    )
      throw error;
    throw toApiError(error, "No se pudo generar el token OAuth automático");
  }
}

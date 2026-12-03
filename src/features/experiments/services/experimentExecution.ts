import { ApiError, toApiError } from "../../../shared/services/ApiError.ts";
import {
  apiKeyHeaders,
  basicAuthHeaders,
  bearerHeaders,
  experimentHeaders,
} from "../../../shared/services/authHeaders.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import type { Metric } from "../../metrics/types/metric.ts";
import type { MetricComparison } from "../../metrics/types/metric.ts";
import { metricsService } from "../../metrics/index.ts";
import type { Experiment, ExperimentMechanism } from "../types/experiment.ts";
import { experimentService } from "./experimentService.ts";
import { experimentRevocationService } from "./experimentRevocationService.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { executeBattery, type BatteryResult } from "./executeBattery.ts";

export interface ExperimentCredential {
  email: string;
  secret: string;
  scenario?: "authentication" | "revocation" | "battery";
}

export interface ExecutionResult {
  experiment: Experiment;
  metrics: Metric[];
  comparison: MetricComparison;
}

export type ExecutionOutcome = ExecutionResult | BatteryResult;

export function isBatteryResult(
  result: ExecutionOutcome,
): result is BatteryResult {
  return "failures" in result;
}

export function credentialHeaders(
  mechanism: ExperimentMechanism,
  credential: ExperimentCredential,
): Record<string, string> {
  switch (mechanism) {
    case "basic":
      return basicAuthHeaders(credential.email.trim(), credential.secret);
    case "api_key":
      return apiKeyHeaders(credential.secret.trim());
    case "jwt":
      return bearerHeaders(credential.secret.trim(), "jwt");
    case "oauth":
      return bearerHeaders(credential.secret.trim(), "oauth");
  }
}

export function invalidCredentialHeaders(
  mechanism: ExperimentMechanism,
  credential: ExperimentCredential,
): Record<string, string> {
  if (mechanism === "basic")
    return basicAuthHeaders(
      credential.email.trim(),
      `${credential.secret}:${crypto.getRandomValues(new Uint32Array(4)).join("-")}`,
    );
  if (mechanism === "jwt") {
    const parts = credential.secret.trim().split(".");
    if (parts.length !== 3 || !parts[2])
      throw new ApiError("El JWT no tiene un formato válido");
    parts[2] = (parts[2][0] === "A" ? "B" : "A") + parts[2].slice(1);
    return bearerHeaders(parts.join("."), "jwt");
  }
  const invalid = `${credential.secret.trim()}.invalid`;
  return mechanism === "api_key"
    ? apiKeyHeaders(invalid)
    : bearerHeaders(invalid, "oauth");
}

function ensureActive(signal: AbortSignal): void {
  if (signal.aborted) throw new ApiError("La ejecución fue interrumpida");
}

export async function verifyUser(
  experiment: Experiment,
  credential: ExperimentCredential,
  signal: AbortSignal,
): Promise<void> {
  try {
    const { data } = await httpClient.get<{ user: LabUser }>("/users/me", {
      headers: credentialHeaders(experiment.mechanism, credential),
      signal,
    });
    if (String(data.user.id) !== experiment.test_user_id)
      throw new ApiError(
        "La credencial no pertenece al usuario de prueba seleccionado",
        { status: 422 },
      );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    const converted = toApiError(
      error,
      "No se pudo verificar la credencial del usuario de prueba",
    );
    throw new ApiError(
      converted.isUnauthorized
        ? "La credencial del usuario de prueba no es válida"
        : "No se pudo verificar la credencial del usuario de prueba",
      { status: converted.status, code: converted.code },
    );
  }
}

async function requestTickets(
  id: number,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<number> {
  try {
    const response = await httpClient.get("/tickets", {
      headers: { ...headers, ...experimentHeaders(id) },
      signal,
      validateStatus: (status) => status >= 200 && status < 500,
    });
    return response.status;
  } catch (error) {
    if (signal.aborted) {
      throw new ApiError("La ejecución fue interrumpida");
    }
    const converted = toApiError(error, "Falló una solicitud experimental");
    // Preservar el mensaje original del test: si NO hay status real
    // (caída de red, timeout, CORS), no inventar "HTTP 0".
    if (converted.status === undefined || converted.status === 0) {
      throw new ApiError(
        "Falló una solicitud experimental; las métricas registradas se conservan",
        { code: converted.code },
      );
    }
    // Solo cuando el server respondió con un status HTTP real, mostrarlo.
    throw new ApiError(
      `El servidor respondió HTTP ${converted.status} al solicitar los tickets. ` +
        "Las métricas registradas hasta el momento se conservan.",
      { status: converted.status, code: converted.code },
    );
  }
}

export async function executeExperiment(
  experiment: Experiment,
  credential: ExperimentCredential,
  options: {
    signal: AbortSignal;
    onStarted: (experiment: Experiment) => void;
    onProgress: (message: string) => void;
  },
): Promise<ExecutionOutcome> {
  if (credential.scenario === "battery") {
    return executeBattery(experiment, credential, options);
  }

  let started = false;
  try {
    if (
      experiment.test_user_id === null ||
      experiment.resources?.length !== 1 ||
      experiment.resources[0] !== "tickets.list"
    ) {
      throw new ApiError(
        "Este experimento no tiene la configuración permitida de usuario y recursos",
      );
    }
    ensureActive(options.signal);
    options.onProgress("Verificando la credencial del usuario de prueba…");
    await verifyUser(experiment, credential, options.signal);
    const revocation = credential.scenario === "revocation";
    if (revocation && experiment.mechanism === "basic")
      throw new ApiError(
        "Basic no tiene revocación de token; utiliza la prueba de autenticación o cambio de privilegios",
      );
    const validHeaders = credentialHeaders(experiment.mechanism, credential);
    const management = sessionHeaders();
    if (
      revocation &&
      Object.entries(validHeaders).some(
        ([header, value]) =>
          management[header] === value &&
          (header === "Authorization" || header === "X-API-Key"),
      )
    ) {
      throw new ApiError(
        "No puedes revocar la credencial con la que administras el laboratorio. Usa una credencial de prueba distinta",
      );
    }
    const invalidHeaders = revocation
      ? null
      : invalidCredentialHeaders(experiment.mechanism, credential);
    ensureActive(options.signal);
    const running = await experimentService.start(experiment.id);
    started = true;
    options.onStarted(running);
    ensureActive(options.signal);
    options.onProgress("En ejecución · solicitud 1 de 2");
    const validStatus = await requestTickets(
      experiment.id,
      validHeaders,
      options.signal,
    );
    if (!(validStatus >= 200 && validStatus < 300) && validStatus !== 403) {
      throw new ApiError(
        `La solicitud con credencial válida devolvió HTTP ${validStatus}; la ejecución no se completó`,
      );
    }
    ensureActive(options.signal);
    if (revocation) {
      options.onProgress(
        "Revocando la credencial de prueba y registrando el evento…",
      );
      await experimentRevocationService.revoke(
        experiment,
        credential.secret,
        options.signal,
      );
      ensureActive(options.signal);
    }
    options.onProgress("En ejecución · solicitud 2 de 2");
    const invalidStatus = await requestTickets(
      experiment.id,
      invalidHeaders ?? validHeaders,
      options.signal,
    );
    if (invalidStatus !== 401)
      throw new ApiError(
        `La prueba negativa devolvió HTTP ${invalidStatus}; se esperaba HTTP 401`,
      );
    ensureActive(options.signal);
    options.onProgress("Consultando las métricas registradas…");
    const results = await metricsService.get(experiment.id, options.signal);
    ensureActive(options.signal);
    const completed = await experimentService.finish(experiment.id);
    return {
      experiment: completed,
      metrics: results.metrics,
      comparison: results.comparison,
    };
  } catch (error) {
    let message =
      error instanceof ApiError
        ? error.message
        : "Ocurrió un fallo operativo durante la ejecución";
    if (started) {
      try {
        await experimentService.finish(experiment.id, "FAILED");
      } catch {
        message +=
          ". No se pudo confirmar el cierre; actualiza el listado para comprobar el estado";
      }
    }
    throw new ApiError(
      message,
      error instanceof ApiError
        ? { status: error.status, code: error.code }
        : {},
    );
  } finally {
    credential.email = "";
    credential.secret = "";
  }
}

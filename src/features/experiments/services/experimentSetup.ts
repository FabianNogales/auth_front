import { ApiError, toApiError } from "../../../shared/services/ApiError.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import type { Experiment } from "../types/experiment.ts";

interface UserRolesResponse {
  roles?: Array<{ name?: unknown }>;
}

/**
 * Deja al sujeto con un único rol VIEWER antes de arrancar la batería.
 * Usa endpoints administrativos (no `POST /experiments/{id}/privileges`
 * porque el experimento todavía no está RUNNING).
 */
export async function resetSubjectRole(
  experiment: Experiment,
  signal: AbortSignal,
): Promise<void> {
  const testUserId = experiment.test_user_id;
  if (testUserId === null) {
    throw new ApiError("El experimento no tiene usuario de prueba configurado");
  }

  let currentRoles: string[];
  try {
    const { data } = await httpClient.get<UserRolesResponse>(
      `/users/${testUserId}`,
      { headers: sessionHeaders(), signal },
    );
    currentRoles = Array.isArray(data.roles)
      ? data.roles
          .map((role) =>
            typeof role === "object" &&
            role !== null &&
            typeof role.name === "string"
              ? role.name
              : null,
          )
          .filter((name): name is string => name !== null)
      : [];
  } catch (error) {
    throw toApiError(error, "No se pudo consultar el rol actual del sujeto");
  }

  const hasViewer = currentRoles.includes("VIEWER");
  try {
    for (const role of currentRoles) {
      if (role === "VIEWER") continue;
      await httpClient.delete(
        `/users/${testUserId}/roles/${encodeURIComponent(role)}`,
        { headers: sessionHeaders(), signal },
      );
    }
    if (!hasViewer) {
      await httpClient.post(
        `/users/${testUserId}/roles`,
        { role: "VIEWER" },
        { headers: sessionHeaders(), signal },
      );
    }
  } catch (error) {
    throw toApiError(error, "No se pudo resetear el rol del sujeto a VIEWER");
  }
}

interface CreatedTicket {
  id?: unknown;
}

function extractTicketId(data: unknown): number {
  if (typeof data !== "object" || data === null) {
    throw new ApiError("El backend no devolvió el ticket creado en el setup");
  }
  const id = (data as CreatedTicket).id;
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1) {
    throw new ApiError(
      "El backend devolvió un ticket sin id válido en el setup",
    );
  }
  return id;
}

/**
 * Crea los 2 tickets base del setup (A: abierto, B: cerrado).
 * NO envía `X-Experiment-Id` para no contaminar las métricas.
 */
export async function createSetupTickets(
  experiment: Experiment,
  signal: AbortSignal,
): Promise<{ ticketAId: number; ticketBId: number }> {
  const prefix = `[EXP-${experiment.id}]`;
  try {
    const ticketAResponse = await httpClient.post<unknown>(
      "/tickets",
      {
        title: `${prefix} ticket A`,
        description: "Battery setup A",
      },
      { headers: sessionHeaders(), signal },
    );
    const ticketAId = extractTicketId(ticketAResponse.data);

    const ticketBResponse = await httpClient.post<unknown>(
      "/tickets",
      {
        title: `${prefix} ticket B closed`,
        description: "Battery setup B",
      },
      { headers: sessionHeaders(), signal },
    );
    const ticketBId = extractTicketId(ticketBResponse.data);

    await httpClient.post(
      `/tickets/${ticketBId}/status`,
      { status: "CLOSED" },
      { headers: sessionHeaders(), signal },
    );

    return { ticketAId, ticketBId };
  } catch (error) {
    throw toApiError(error, "Falló el setup de tickets de la batería");
  }
}
/** Lee roles actuales del usuario de prueba. */
export async function readSubjectRoles(
  testUserId: string,
  signal: AbortSignal,
): Promise<string[]> {
  try {
    const { data } = await httpClient.get<UserRolesResponse>(
      `/users/${testUserId}`,
      { headers: sessionHeaders(), signal },
    );
    return Array.isArray(data.roles)
      ? data.roles
          .map((role) =>
            typeof role === "object" &&
            role !== null &&
            typeof role.name === "string"
              ? role.name
              : null,
          )
          .filter((name): name is string => name !== null)
      : [];
  } catch (error) {
    throw toApiError(error, "No se pudieron leer los roles del test user");
  }
}

/**
 * Deja al test user con exactamente `targetRoles`.
 * 1. GET roles actuales
 * 2. DELETE los que sobran
 * 3. POST los que faltan
 */
export async function setSubjectRoles(
  testUserId: string,
  targetRoles: string[],
  signal: AbortSignal,
): Promise<void> {
  const current = await readSubjectRoles(testUserId, signal);
  const toAdd = targetRoles.filter((r) => !current.includes(r));
  const toRemove = current.filter((r) => !targetRoles.includes(r));
  try {
    for (const role of toRemove) {
      await httpClient.delete(
        `/users/${testUserId}/roles/${encodeURIComponent(role)}`,
        { headers: sessionHeaders(), signal },
      );
    }
    for (const role of toAdd) {
      await httpClient.post(
        `/users/${testUserId}/roles`,
        { role },
        { headers: sessionHeaders(), signal },
      );
    }
  } catch (error) {
    throw toApiError(error, "No se pudieron aplicar los roles del test user");
  }
}

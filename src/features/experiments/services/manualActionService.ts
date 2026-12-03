import { ApiError, toApiError } from "../../../shared/services/ApiError.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";
import { experimentHeaders } from "../../../shared/services/authHeaders.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import type { LabCredential } from "../../authentication/services/labCredentialService.ts";
import type {
  CreateTicketInput,
  EscalateTicketInput,
  Ticket,
  TicketStatus,
} from "../../tickets/types/ticket.ts";
import type { Metric, MetricComparison } from "../../metrics/types/metric.ts";
import type { Experiment } from "../types/experiment.ts";
import type { BatteryActionResult } from "../utils/batteryConfig.ts";
import {
  experimentRoleService,
  type RoleChangeEvent,
} from "./experimentRoleService.ts";
import { experimentRevocationService } from "./experimentRevocationService.ts";
import { experimentService } from "./experimentService.ts";

/** Acción manual con latencia y status. Compatible con BatteryActionResult. */
export interface ActionCall extends BatteryActionResult {
  latencyMs: number;
}

export interface EventFeed {
  roleChanges: RoleChangeEvent[];
  revokedCount: number;
  roleChangesCount: number;
}

export interface MetricSnapshot {
  metrics: Metric[];
  comparison: MetricComparison;
}

interface RawEvent {
  event_type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

function authForSubject(
  experiment: Experiment,
  credential: LabCredential,
): Record<string, string> {
  return {
    ...credential.headers,
    ...experimentHeaders(experiment.id),
  };
}

async function call(
  method: "GET" | "POST" | "PUT" | "DELETE",
  path: string,
  headers: Record<string, string>,
  body: unknown,
  signal: AbortSignal,
): Promise<ActionCall> {
  const started = performance.now();
  const response = await httpClient.request({
    method,
    url: path,
    headers,
    data: body,
    signal,
    validateStatus: () => true,
  });
  return {
    status: response.status,
    layer:
      typeof response.data === "object" &&
      response.data !== null &&
      typeof (response.data as { layer?: unknown }).layer === "string"
        ? (response.data as { layer: string }).layer
        : null,
    body: response.data,
    latencyMs: Math.round(performance.now() - started),
  };
}

export const manualActionService = {
  // ---- Acciones del sujeto (con X-Experiment-Id) ----

  getTickets(
    experiment: Experiment,
    credential: LabCredential,
    signal: AbortSignal,
  ) {
    return call(
      "GET",
      "/tickets",
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },
  getTicket(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    signal: AbortSignal,
  ) {
    return call(
      "GET",
      `/tickets/${ticketId}`,
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },
  getTicketHistory(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    signal: AbortSignal,
  ) {
    return call(
      "GET",
      `/tickets/${ticketId}/history`,
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },
  getTicketViews(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    signal: AbortSignal,
  ) {
    return call(
      "GET",
      `/tickets/${ticketId}/views`,
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },
  getTicketEscalations(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    signal: AbortSignal,
  ) {
    return call(
      "GET",
      `/tickets/${ticketId}/escalations`,
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },
  createTicket(
    experiment: Experiment,
    credential: LabCredential,
    input: CreateTicketInput,
    signal: AbortSignal,
  ) {
    return call(
      "POST",
      "/tickets",
      authForSubject(experiment, credential),
      input,
      signal,
    );
  },
  updateTicket(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    input: { title: string; description?: string; priority?: string },
    signal: AbortSignal,
  ) {
    return call(
      "PUT",
      `/tickets/${ticketId}`,
      authForSubject(experiment, credential),
      input,
      signal,
    );
  },
  assignTicket(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    userId: number,
    signal: AbortSignal,
  ) {
    return call(
      "POST",
      `/tickets/${ticketId}/assign`,
      authForSubject(experiment, credential),
      { user_id: userId },
      signal,
    );
  },
  escalateTicket(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    input: EscalateTicketInput,
    signal: AbortSignal,
  ) {
    return call(
      "POST",
      `/tickets/${ticketId}/escalate`,
      authForSubject(experiment, credential),
      input,
      signal,
    );
  },
  changeTicketStatus(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    status: TicketStatus,
    signal: AbortSignal,
  ) {
    return call(
      "POST",
      `/tickets/${ticketId}/status`,
      authForSubject(experiment, credential),
      { status },
      signal,
    );
  },
  deleteTicket(
    experiment: Experiment,
    credential: LabCredential,
    ticketId: number,
    signal: AbortSignal,
  ) {
    return call(
      "DELETE",
      `/tickets/${ticketId}`,
      authForSubject(experiment, credential),
      undefined,
      signal,
    );
  },

  // ---- Acciones admin (sessionHeaders) ----

  async changeRole(experiment: Experiment, newRole: string): Promise<void> {
    const testUserId = experiment.test_user_id;
    if (testUserId === null) {
      throw new ApiError("El experimento no tiene usuario de prueba");
    }
    const history = await experimentRoleService.history(experiment.id);
    const current = history[0]?.payload.added?.[0] ?? "VIEWER";
    await experimentRoleService.change(experiment.id, testUserId, newRole, [
      current,
    ]);
  },

  async revokeCredential(
    experiment: Experiment,
    credential: LabCredential,
    signal: AbortSignal,
  ): Promise<void> {
    await experimentRevocationService.revoke(
      experiment,
      credential.secret,
      signal,
    );
  },

  async start(experiment: Experiment): Promise<Experiment> {
    return experimentService.start(experiment.id);
  },

  async finish(experiment: Experiment): Promise<Experiment> {
    return experimentService.finish(experiment.id);
  },

  async events(
    experiment: Experiment,
    signal: AbortSignal,
  ): Promise<EventFeed> {
    try {
      const { data } = await httpClient.get<RawEvent[]>(
        `/experiments/${experiment.id}/events`,
        { headers: sessionHeaders(), signal },
      );
      const roleChanges: RoleChangeEvent[] = data
        .filter((event) => event.event_type === "role_change")
        .map((event) => ({
          event_type: event.event_type,
          created_at: event.created_at,
          payload: {
            user_id:
              typeof event.payload.user_id === "number"
                ? event.payload.user_id
                : undefined,
            added: Array.isArray(event.payload.added)
              ? (event.payload.added as unknown[]).filter(
                  (v): v is string => typeof v === "string",
                )
              : undefined,
            removed: Array.isArray(event.payload.removed)
              ? (event.payload.removed as unknown[]).filter(
                  (v): v is string => typeof v === "string",
                )
              : undefined,
            admin_id:
              typeof event.payload.admin_id === "number"
                ? event.payload.admin_id
                : null,
            admin_name:
              typeof event.payload.admin_name === "string"
                ? event.payload.admin_name
                : null,
            after_metric_id:
              typeof event.payload.after_metric_id === "number"
                ? event.payload.after_metric_id
                : undefined,
          },
        }));
      const revokedCount = data.filter(
        (event) => event.event_type === "credential_revoked",
      ).length;
      return {
        roleChanges,
        revokedCount,
        roleChangesCount: roleChanges.length,
      };
    } catch (error) {
      throw toApiError(
        error,
        "No se pudieron cargar los eventos del experimento",
      );
    }
  },

  async metrics(
    experiment: Experiment,
    signal: AbortSignal,
  ): Promise<MetricSnapshot> {
    try {
      const response = await httpClient.get<unknown>(
        `/experiments/${experiment.id}/metrics`,
        { headers: sessionHeaders(), signal },
      );
      return asMetricSnapshot(response.data);
    } catch (error) {
      throw toApiError(
        error,
        "No se pudieron cargar las métricas del experimento",
      );
    }
  },

  // ---- Herramientas de ticket (SIN X-Experiment-Id) ----

  async createTestTicket(
    experiment: Experiment,
    closed: boolean,
    signal: AbortSignal,
  ): Promise<Ticket> {
    try {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const payload: CreateTicketInput = {
        title: `[EXP-${experiment.id}] prueba-${stamp}`,
        description: closed ? "Ticket CLOSED de prueba" : "Ticket de prueba",
      };
      const { data: created } = await httpClient.post<Ticket>(
        "/tickets",
        payload,
        { headers: sessionHeaders(), signal },
      );
      if (closed) {
        await httpClient.post(
          `/tickets/${created.id}/status`,
          { status: "CLOSED" satisfies TicketStatus },
          { headers: sessionHeaders(), signal },
        );
      }
      return created;
    } catch (error) {
      throw toApiError(error, "No se pudo crear el ticket de prueba");
    }
  },

  getUsers(): Promise<LabUser[]> {
    return httpClient
      .get<LabUser[]>("/users", { headers: sessionHeaders() })
      .then((response) => response.data);
  },
};

/** Normaliza la respuesta de /experiments/{id}/metrics a un shape seguro. */
function asMetricSnapshot(value: unknown): MetricSnapshot {
  const empty: MetricSnapshot = {
    metrics: [],
    comparison: { rows: [], losses: 0, valid: false },
  };
  if (typeof value !== "object" || value === null) return empty;
  const candidate = value as { metrics?: unknown; comparison?: unknown };
  if (!Array.isArray(candidate.metrics)) return empty;
  return {
    metrics: candidate.metrics as Metric[],
    comparison:
      typeof candidate.comparison === "object" && candidate.comparison !== null
        ? (candidate.comparison as MetricComparison)
        : empty.comparison,
  };
}

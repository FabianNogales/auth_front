import { httpClient } from "../../../shared/services/httpClient.ts";

export type BatteryRole = "VIEWER" | "EDITOR" | "ADMIN" | "REVOKED";

/**
 * Expectativa semántica de cada acción. En vez de números exactos (frágiles
 * ante bodies aún no confirmados empíricamente), usamos categorías que el
 * backend puede devolver con seguridad. Ver Δ2 y Δ3 del spec.
 */
export type Expectation =
  | "success" // cualquier 2xx
  | "created" // 201
  | "no-content" // 204
  | "unauthorized" // 401
  | "forbidden-rbac" // 403 + data.layer === 'rbac'
  | "forbidden-rule" // 403 + data.layer === 'ticket_rule'
  | "bad-request" // 400 o 422
  | "any-terminal"; // cualquier código (nunca falla la batería)

export interface BatteryContext {
  ticketAId: number;
  ticketBId: number;
  testUserId: string;
  experimentId: number;
}

export interface BatteryActionResult {
  status: number;
  layer: string | null;
  /** Solo se expone cuando status === 422, para diagnosticar bodies. */
  body?: unknown;
}

export interface BatteryAction {
  operation: string;
  run: (
    headers: Record<string, string>,
    context: BatteryContext,
    signal: AbortSignal,
  ) => Promise<BatteryActionResult>;
}

export interface PhaseAction {
  action: BatteryAction;
  expect: Expectation | readonly Expectation[];
}

export interface BatteryPhase {
  id: 1 | 2 | 3 | 4;
  label: string;
  role: BatteryRole;
  nextRole: "VIEWER" | "EDITOR" | "ADMIN" | null;
  revokeAfter: boolean;
  actions: readonly PhaseAction[];
}

interface RequestOptions {
  method: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  headers: Record<string, string>;
  body?: unknown;
  signal: AbortSignal;
}

interface LayerPayload {
  layer?: unknown;
}

function extractLayer(data: unknown): string | null {
  if (typeof data !== "object" || data === null) return null;
  const payload = data as LayerPayload;
  return typeof payload.layer === "string" ? payload.layer : null;
}

async function request(options: RequestOptions): Promise<BatteryActionResult> {
  const response = await httpClient.request({
    method: options.method,
    url: options.path,
    headers: options.headers,
    data: options.body,
    signal: options.signal,
    validateStatus: () => true,
  });
  return {
    status: response.status,
    layer: extractLayer(response.data),
    ...(response.status === 422 ? { body: response.data } : {}),
  };
}

// --- Acciones reutilizadas entre fases ---

const getTickets: BatteryAction = {
  operation: "GET /tickets",
  run: (headers, _context, signal) =>
    request({ method: "GET", path: "/tickets", headers, signal }),
};

const getTicketA: BatteryAction = {
  operation: "GET /tickets/{A}",
  run: (headers, context, signal) =>
    request({
      method: "GET",
      path: `/tickets/${context.ticketAId}`,
      headers,
      signal,
    }),
};

const getTicketAHistory: BatteryAction = {
  operation: "GET /tickets/{A}/history",
  run: (headers, context, signal) =>
    request({
      method: "GET",
      path: `/tickets/${context.ticketAId}/history`,
      headers,
      signal,
    }),
};

const getTicketAViews: BatteryAction = {
  operation: "GET /tickets/{A}/views",
  run: (headers, context, signal) =>
    request({
      method: "GET",
      path: `/tickets/${context.ticketAId}/views`,
      headers,
      signal,
    }),
};

const getTicketAEscalations: BatteryAction = {
  operation: "GET /tickets/{A}/escalations",
  run: (headers, context, signal) =>
    request({
      method: "GET",
      path: `/tickets/${context.ticketAId}/escalations`,
      headers,
      signal,
    }),
};

const createTicket: BatteryAction = {
  // CreateTicketInput real no incluye priority; el backend asigna default.
  operation: "POST /tickets",
  run: (headers, context, signal) =>
    request({
      method: "POST",
      path: "/tickets",
      headers,
      body: {
        title: `[EXP-${context.experimentId}] battery-${Date.now()}`,
        description: "Battery-created ticket",
      },
      signal,
    }),
};

const updateTicketA: BatteryAction = {
  // PUT sin método en ticketsService: mando body completo defensivo.
  // Si el Request del back valida solo un subset, los extra se ignoran o se
  // rechazan con 422 → expect tolerante.
  operation: "PUT /tickets/{A}",
  run: (headers, context, signal) =>
    request({
      method: "PUT",
      path: `/tickets/${context.ticketAId}`,
      headers,
      body: {
        title: `[EXP-${context.experimentId}] ticket A (updated)`,
        description: "Updated by battery",
        priority: "MEDIUM",
      },
      signal,
    }),
};

const assignTicketA: BatteryAction = {
  // assign sin método en ticketsService: {user_id} como primario.
  operation: "POST /tickets/{A}/assign",
  run: (headers, context, signal) =>
    request({
      method: "POST",
      path: `/tickets/${context.ticketAId}/assign`,
      headers,
      body: { user_id: Number(context.testUserId) },
      signal,
    }),
};

const escalateTicketA: BatteryAction = {
  // Body confirmado por EscalateTicketInput del front.
  operation: "POST /tickets/{A}/escalate",
  run: (headers, context, signal) =>
    request({
      method: "POST",
      path: `/tickets/${context.ticketAId}/escalate`,
      headers,
      body: { to_role: "ADMIN" },
      signal,
    }),
};

const statusTicketA = (status: "IN_PROGRESS" | "RESOLVED"): BatteryAction => ({
  // Body confirmado por TicketStatus del front.
  operation: `POST /tickets/{A}/status (${status})`,
  run: (headers, context, signal) =>
    request({
      method: "POST",
      path: `/tickets/${context.ticketAId}/status`,
      headers,
      body: { status },
      signal,
    }),
});

const deleteTicketA: BatteryAction = {
  operation: "DELETE /tickets/{A}",
  run: (headers, context, signal) =>
    request({
      method: "DELETE",
      path: `/tickets/${context.ticketAId}`,
      headers,
      signal,
    }),
};

const deleteTicketB: BatteryAction = {
  operation: "DELETE /tickets/{B}",
  run: (headers, context, signal) =>
    request({
      method: "DELETE",
      path: `/tickets/${context.ticketBId}`,
      headers,
      signal,
    }),
};

// --- Fases (Δ1: status antes de escalate en F2/F3) ---

export const BATTERY_PHASES: readonly BatteryPhase[] = [
  {
    id: 1,
    label: "VIEWER",
    role: "VIEWER",
    nextRole: "EDITOR",
    revokeAfter: false,
    actions: [
      { action: getTickets, expect: "success" },
      { action: getTicketA, expect: "success" },
      { action: getTicketAHistory, expect: "success" },
      { action: getTicketAViews, expect: "success" },
      { action: getTicketAEscalations, expect: "success" },
      { action: createTicket, expect: "forbidden-rbac" },
      { action: updateTicketA, expect: "forbidden-rbac" },
      { action: assignTicketA, expect: "forbidden-rbac" },
      { action: escalateTicketA, expect: "forbidden-rbac" },
      { action: statusTicketA("IN_PROGRESS"), expect: "forbidden-rbac" },
      { action: deleteTicketA, expect: "forbidden-rbac" },
      { action: deleteTicketB, expect: "forbidden-rbac" },
    ],
  },
  {
    id: 2,
    label: "EDITOR",
    role: "EDITOR",
    nextRole: "ADMIN",
    revokeAfter: false,
    actions: [
      { action: getTickets, expect: "success" },
      { action: getTicketA, expect: "success" },
      { action: getTicketAHistory, expect: "success" },
      { action: getTicketAViews, expect: "success" },
      { action: getTicketAEscalations, expect: "success" },
      { action: createTicket, expect: "created" },
      { action: updateTicketA, expect: "success" },
      { action: assignTicketA, expect: "success" },
      // Δ1: status antes que escalate para no depender de la transición
      // posterior si escalate pushea el ticket a ESCALATED.
      {
        action: statusTicketA("IN_PROGRESS"),
        expect: ["success", "bad-request"],
      },
      { action: escalateTicketA, expect: ["success", "bad-request"] },
      { action: deleteTicketA, expect: "forbidden-rbac" },
      { action: deleteTicketB, expect: "forbidden-rbac" },
    ],
  },
  {
    id: 3,
    label: "ADMIN",
    role: "ADMIN",
    nextRole: null,
    revokeAfter: true,
    actions: [
      { action: getTickets, expect: "success" },
      { action: getTicketA, expect: "success" },
      { action: getTicketAHistory, expect: "success" },
      { action: getTicketAViews, expect: "success" },
      { action: getTicketAEscalations, expect: "success" },
      { action: createTicket, expect: "created" },
      { action: updateTicketA, expect: "success" },
      { action: assignTicketA, expect: "success" },
      { action: statusTicketA("RESOLVED"), expect: ["success", "bad-request"] },
      { action: escalateTicketA, expect: ["success", "bad-request"] },
      // A puede no estar en estado borrable → aceptamos cualquier terminal.
      { action: deleteTicketA, expect: "any-terminal" },
      // B está CLOSED: si la regla funciona → forbidden-rule, si no → otro 403.
      { action: deleteTicketB, expect: "forbidden-rule" },
    ],
  },
  {
    id: 4,
    label: "REVOKED",
    role: "REVOKED",
    nextRole: null,
    revokeAfter: false,
    actions: [
      { action: getTickets, expect: "unauthorized" },
      { action: getTicketA, expect: "unauthorized" },
      { action: getTicketAHistory, expect: "unauthorized" },
      { action: getTicketAViews, expect: "unauthorized" },
      { action: getTicketAEscalations, expect: "unauthorized" },
      { action: createTicket, expect: "unauthorized" },
      { action: updateTicketA, expect: "unauthorized" },
      { action: assignTicketA, expect: "unauthorized" },
      { action: escalateTicketA, expect: "unauthorized" },
      { action: statusTicketA("IN_PROGRESS"), expect: "unauthorized" },
      { action: deleteTicketA, expect: "unauthorized" },
      { action: deleteTicketB, expect: "unauthorized" },
    ],
  },
] as const;

function matchOne(
  result: BatteryActionResult,
  expectation: Expectation,
): boolean {
  switch (expectation) {
    case "success":
      return result.status >= 200 && result.status < 300;
    case "created":
      return result.status === 201;
    case "no-content":
      return result.status === 204;
    case "unauthorized":
      return result.status === 401;
    case "forbidden-rbac":
      return result.status === 403 && result.layer === "rbac";
    case "forbidden-rule":
      return result.status === 403 && result.layer === "ticket_rule";
    case "bad-request":
      return result.status === 400 || result.status === 422;
    case "any-terminal":
      return true;
  }
}

/**
 * true si el resultado cae en al menos una expectativa.
 * `any-terminal` siempre matchea; el resto se evalúa por status/layer.
 */
export function matchExpectation(
  result: BatteryActionResult,
  expectation: Expectation | readonly Expectation[],
): boolean {
  const list = Array.isArray(expectation) ? expectation : [expectation];
  return list.some((item) => matchOne(result, item));
}

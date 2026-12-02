import { describe, expect, it } from "vitest";
import {
  BATTERY_PHASES,
  matchExpectation,
  type BatteryActionResult,
} from "./batteryConfig.ts";

const ok = (
  status: number,
  layer: string | null = null,
): BatteryActionResult => ({
  status,
  layer,
});

describe("batteryConfig", () => {
  it("define exactamente 4 fases y 12 acciones por fase (48 métricas)", () => {
    expect(BATTERY_PHASES).toHaveLength(4);
    for (const phase of BATTERY_PHASES) {
      expect(phase.actions).toHaveLength(12);
    }
    const total = BATTERY_PHASES.reduce(
      (sum, phase) => sum + phase.actions.length,
      0,
    );
    expect(total).toBe(48);
  });

  it("respeta la secuencia de roles y revocación", () => {
    expect(BATTERY_PHASES[0].role).toBe("VIEWER");
    expect(BATTERY_PHASES[0].nextRole).toBe("EDITOR");
    expect(BATTERY_PHASES[1].role).toBe("EDITOR");
    expect(BATTERY_PHASES[1].nextRole).toBe("ADMIN");
    expect(BATTERY_PHASES[2].role).toBe("ADMIN");
    expect(BATTERY_PHASES[2].nextRole).toBeNull();
    expect(BATTERY_PHASES[2].revokeAfter).toBe(true);
    expect(BATTERY_PHASES[3].role).toBe("REVOKED");
    expect(BATTERY_PHASES[3].revokeAfter).toBe(false);
  });

  it("FASE 1: reads success, writes forbidden-rbac", () => {
    const phase = BATTERY_PHASES[0];
    for (let i = 0; i < 5; i++) {
      expect(phase.actions[i].expect).toBe("success");
    }
    for (let i = 5; i < 12; i++) {
      expect(phase.actions[i].expect).toBe("forbidden-rbac");
    }
  });

  it("FASE 2: reordena status antes de escalate (Δ1)", () => {
    const phase = BATTERY_PHASES[1];
    expect(phase.actions[8].action.operation).toContain("status");
    expect(phase.actions[9].action.operation).toContain("escalate");
    // Ambas son tolerantes a 422
    expect(phase.actions[8].expect).toEqual(["success", "bad-request"]);
    expect(phase.actions[9].expect).toEqual(["success", "bad-request"]);
    // Deletes siguen siendo rbac
    expect(phase.actions[10].expect).toBe("forbidden-rbac");
    expect(phase.actions[11].expect).toBe("forbidden-rbac");
  });

  it("FASE 3: DELETE A any-terminal, DELETE B forbidden-rule", () => {
    const phase = BATTERY_PHASES[2];
    expect(phase.actions[8].action.operation).toContain("status");
    expect(phase.actions[9].action.operation).toContain("escalate");
    expect(phase.actions[10].expect).toBe("any-terminal");
    expect(phase.actions[11].expect).toBe("forbidden-rule");
  });

  it("FASE 4: todas unauthorized", () => {
    for (const phaseAction of BATTERY_PHASES[3].actions) {
      expect(phaseAction.expect).toBe("unauthorized");
    }
  });
});

describe("matchExpectation", () => {
  it("success acepta cualquier 2xx", () => {
    expect(matchExpectation(ok(200), "success")).toBe(true);
    expect(matchExpectation(ok(201), "success")).toBe(true);
    expect(matchExpectation(ok(204), "success")).toBe(true);
    expect(matchExpectation(ok(401), "success")).toBe(false);
  });

  it("created solo 201", () => {
    expect(matchExpectation(ok(201), "created")).toBe(true);
    expect(matchExpectation(ok(200), "created")).toBe(false);
  });

  it("no-content solo 204", () => {
    expect(matchExpectation(ok(204), "no-content")).toBe(true);
    expect(matchExpectation(ok(200), "no-content")).toBe(false);
  });

  it("unauthorized solo 401", () => {
    expect(matchExpectation(ok(401), "unauthorized")).toBe(true);
    expect(matchExpectation(ok(403), "unauthorized")).toBe(false);
  });

  it("forbidden-rbac exige 403 + layer rbac", () => {
    expect(matchExpectation(ok(403, "rbac"), "forbidden-rbac")).toBe(true);
    expect(matchExpectation(ok(403, "ticket_rule"), "forbidden-rbac")).toBe(
      false,
    );
    expect(matchExpectation(ok(401), "forbidden-rbac")).toBe(false);
  });

  it("forbidden-rule exige 403 + layer ticket_rule", () => {
    expect(matchExpectation(ok(403, "ticket_rule"), "forbidden-rule")).toBe(
      true,
    );
    expect(matchExpectation(ok(403, "rbac"), "forbidden-rule")).toBe(false);
  });

  it("bad-request acepta 400 y 422", () => {
    expect(matchExpectation(ok(400), "bad-request")).toBe(true);
    expect(matchExpectation(ok(422), "bad-request")).toBe(true);
    expect(matchExpectation(ok(200), "bad-request")).toBe(false);
  });

  it("any-terminal siempre matchea", () => {
    for (const status of [200, 201, 204, 400, 401, 403, 404, 422, 500]) {
      expect(matchExpectation(ok(status), "any-terminal")).toBe(true);
    }
  });

  it("array de expectativas = OR", () => {
    expect(matchExpectation(ok(200), ["success", "bad-request"])).toBe(true);
    expect(matchExpectation(ok(422), ["success", "bad-request"])).toBe(true);
    expect(matchExpectation(ok(500), ["success", "bad-request"])).toBe(false);
  });
});

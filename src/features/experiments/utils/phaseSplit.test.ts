import { describe, expect, it } from "vitest";
import { phaseSplit } from "./phaseSplit.ts";
import type { Metric } from "../../metrics/types/metric.ts";
import type { RoleChangeEvent } from "../services/experimentRoleService.ts";

const metric = (id: number): Metric =>
  ({
    id,
    mechanism: "jwt",
    operation: "GET /tickets",
    http_status: 200,
    latency_ms: 10,
    auth_ms: 2,
    credential_size: 100,
    round_trips: 1,
    failed_layer: null,
    occurred_at: "2026-12-01T00:00:00Z",
    experiment_id: 1,
  }) as Metric;

const change = (
  after: number,
  removed: string[],
  added: string[],
  createdAt: string,
): RoleChangeEvent => ({
  event_type: "role_change",
  created_at: createdAt,
  payload: { removed, added, after_metric_id: after },
});

describe("phaseSplit", () => {
  it('sin changes → 1 fase "inicial"', () => {
    const phases = phaseSplit([metric(1), metric(2)], []);
    expect(phases).toHaveLength(1);
    expect(phases[0].label).toBe("inicial");
    expect(phases[0].metrics.map((m) => m.id)).toEqual([1, 2]);
  });

  it("1 change → 2 fases (inicial + después)", () => {
    const phases = phaseSplit(
      [metric(1), metric(2), metric(3), metric(4)],
      [change(2, ["VIEWER"], ["EDITOR"], "2026-12-01T00:00:01Z")],
    );
    expect(phases.map((p) => p.label)).toEqual(["VIEWER", "EDITOR"]);
    expect(phases[0].metrics.map((m) => m.id)).toEqual([1, 2]);
    expect(phases[1].metrics.map((m) => m.id)).toEqual([3, 4]);
  });

  it("2 changes → 3 fases (VIEWER, EDITOR, ADMIN)", () => {
    const phases = phaseSplit(
      [metric(1), metric(2), metric(3), metric(4), metric(5)],
      [
        change(2, ["VIEWER"], ["EDITOR"], "2026-12-01T00:00:01Z"),
        change(4, ["EDITOR"], ["ADMIN"], "2026-12-01T00:00:02Z"),
      ],
    );
    expect(phases.map((p) => p.label)).toEqual(["VIEWER", "EDITOR", "ADMIN"]);
    expect(phases[0].metrics.map((m) => m.id)).toEqual([1, 2]);
    expect(phases[1].metrics.map((m) => m.id)).toEqual([3, 4]);
    expect(phases[2].metrics.map((m) => m.id)).toEqual([5]);
  });

  it("ordena changes cronológicamente aunque vengan al revés", () => {
    const phases = phaseSplit(
      [metric(1), metric(2), metric(3)],
      [
        change(2, ["EDITOR"], ["ADMIN"], "2026-12-01T00:00:02Z"),
        change(1, ["VIEWER"], ["EDITOR"], "2026-12-01T00:00:01Z"),
      ],
    );
    expect(phases.map((p) => p.label)).toEqual(["VIEWER", "EDITOR", "ADMIN"]);
  });
});

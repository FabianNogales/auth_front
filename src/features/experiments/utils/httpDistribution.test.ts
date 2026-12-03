import { describe, expect, it } from "vitest";
import { httpDistribution, summaryByMechanism } from "./httpDistribution.ts";
import type { Metric } from "../../metrics/types/metric.ts";

const metric = (overrides: Partial<Metric>): Metric =>
  ({
    id: 1,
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
    ...overrides,
  }) as Metric;

describe("httpDistribution", () => {
  it("agrupa por mecanismo y operación", () => {
    const dist = httpDistribution([
      metric({
        id: 1,
        mechanism: "jwt",
        operation: "GET /tickets",
        http_status: 200,
      }),
      metric({
        id: 2,
        mechanism: "jwt",
        operation: "GET /tickets",
        http_status: 200,
      }),
      metric({
        id: 3,
        mechanism: "basic",
        operation: "GET /tickets",
        http_status: 401,
      }),
    ]);
    expect(dist.mechanisms).toEqual(["basic", "jwt"]);
    expect(dist.operations).toEqual(["GET /tickets"]);
    expect(dist.cells.get("jwt|GET /tickets")?.counts).toEqual({ "200": 2 });
    expect(dist.cells.get("basic|GET /tickets")?.counts).toEqual({ "401": 1 });
  });

  it("separa 403 por failed_layer", () => {
    const dist = httpDistribution([
      metric({ id: 1, http_status: 403, failed_layer: "rbac" }),
      metric({ id: 2, http_status: 403, failed_layer: "rbac" }),
      metric({ id: 3, http_status: 403, failed_layer: "ticket_rule" }),
    ]);
    expect(dist.cells.get("jwt|GET /tickets")?.counts).toEqual({
      "403-rbac": 2,
      "403-ticket_rule": 1,
    });
  });

  it("separa 422 como categoría aparte", () => {
    const dist = httpDistribution([
      metric({ id: 1, http_status: 422 }),
      metric({ id: 2, http_status: 200 }),
    ]);
    expect(dist.cells.get("jwt|GET /tickets")?.counts).toEqual({
      "422": 1,
      "200": 1,
    });
  });

  it('ignora mecanismo "none"', () => {
    const dist = httpDistribution([
      metric({ id: 1, mechanism: "none" }),
      metric({ id: 2, mechanism: "jwt" }),
    ]);
    expect(dist.mechanisms).toEqual(["jwt"]);
  });
});

describe("summaryByMechanism", () => {
  it("agrega totales y status", () => {
    const summary = summaryByMechanism([
      metric({ id: 1, mechanism: "jwt", http_status: 200 }),
      metric({
        id: 2,
        mechanism: "jwt",
        http_status: 403,
        failed_layer: "rbac",
      }),
      metric({ id: 3, mechanism: "basic", http_status: 401 }),
    ]);
    expect(summary.get("jwt")?.total).toBe(2);
    expect(summary.get("jwt")?.byStatus).toEqual({ "200": 1, "403-rbac": 1 });
    expect(summary.get("basic")?.byStatus).toEqual({ "401": 1 });
  });
});

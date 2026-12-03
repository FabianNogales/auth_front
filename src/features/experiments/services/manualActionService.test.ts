import { afterEach, describe, expect, it, vi } from "vitest";
import { httpClient } from "../../../shared/services/httpClient.ts";
import { manualActionService } from "./manualActionService.ts";
import type { LabCredential } from "../../authentication/services/labCredentialService.ts";
import type { Experiment } from "../types/experiment.ts";

const experiment: Experiment = {
  id: 1,
  name: "Test",
  mechanism: "jwt",
  status: "RUNNING",
  test_user_id: "4",
  resources: ["tickets.list"],
  created_at: null,
  started_at: null,
  finished_at: null,
};

const credential: LabCredential = {
  headers: { Authorization: "Bearer test" },
  email: "ana@lab.test",
  secret: "test",
  source: "jwt",
};

const signal = new AbortController().signal;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("manualActionService", () => {
  it("getTickets devuelve status + latency + layer null", async () => {
    vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 200,
      data: [],
      headers: {},
      config: {},
    } as never);
    const result = await manualActionService.getTickets(
      experiment,
      credential,
      signal,
    );
    expect(result.status).toBe(200);
    expect(result.layer).toBeNull();
    expect(typeof result.latencyMs).toBe("number");
  });

  it("expone body del 422", async () => {
    vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 422,
      data: { errors: { title: ["required"] } },
      headers: {},
      config: {},
    } as never);
    const result = await manualActionService.updateTicket(
      experiment,
      credential,
      5,
      { title: "" },
      signal,
    );
    expect(result.status).toBe(422);
    expect(result.body).toEqual({ errors: { title: ["required"] } });
  });

  it("getTicket propaga status 404", async () => {
    vi.spyOn(httpClient, "request").mockResolvedValue({
      status: 404,
      data: { error: "not_found" },
      headers: {},
      config: {},
    } as never);
    const result = await manualActionService.getTicket(
      experiment,
      credential,
      999,
      signal,
    );
    expect(result.status).toBe(404);
    expect(result.body).toEqual({ error: "not_found" });
  });
});

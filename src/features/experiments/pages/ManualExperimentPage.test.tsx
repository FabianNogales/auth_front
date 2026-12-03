import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";

vi.mock("../hooks/useManualExperiment.ts", () => ({
  useManualExperiment: () => ({
    experiments: [],
    experiment: null,
    loadingList: false,
    errorList: null,
    events: null,
    metrics: null,
    loadingEvents: false,
    loadingMetrics: false,
    select: vi.fn(),
    reload: vi.fn(),
    start: vi.fn(),
    finish: vi.fn(),
    refreshEvents: vi.fn(),
    refreshMetrics: vi.fn(),
    currentRole: () => "VIEWER",
    isRevoked: () => false,
  }),
}));

vi.mock("../hooks/useExperimentActions.ts", () => ({
  useExperimentActions: () => ({
    log: [],
    pending: null,
    error: null,
    run: vi.fn(async () => null),
    reset: vi.fn(),
  }),
}));

vi.mock("../../users/hooks/useUserNames.ts", () => ({
  useUserNames: () => ({
    users: { data: [], isPending: false, isError: false },
    nameOf: () => "—",
  }),
}));

vi.mock("react-router", () => ({
  useSearchParams: () => [new URLSearchParams(), vi.fn()],
}));

import { ManualExperimentPage } from "./ManualExperimentPage.tsx";

describe("ManualExperimentPage", () => {
  it("renderiza el título y el selector cuando no hay experimento", () => {
    const client = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    render(
      <QueryClientProvider client={client}>
        <ManualExperimentPage />
      </QueryClientProvider>,
    );
    expect(
      screen.getByRole("heading", { name: /experimentos manuales/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: /selector de experimento/i }),
    ).toBeInTheDocument();
    client.clear();
  });
});

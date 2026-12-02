import { useCallback, useRef, useState } from "react";
import type { ActionCall } from "../services/manualActionService.ts";

export interface ActionLogEntry extends ActionCall {
  id: number;
  operation: string;
  occurredAt: string;
  source: "READ" | "WRITE" | "DELETE" | "ROLE" | "REVOKE" | "TEST";
}

export interface UseExperimentActionsResult {
  log: ActionLogEntry[];
  pending: string | null;
  error: string | null;
  run: (
    operation: string,
    source: ActionLogEntry["source"],
    task: () => Promise<ActionCall>,
  ) => Promise<ActionCall | null>;
  reset: () => void;
}

export function useExperimentActions(): UseExperimentActionsResult {
  const [log, setLog] = useState<ActionLogEntry[]>([]);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  const run = useCallback(
    async (
      operation: string,
      source: ActionLogEntry["source"],
      task: () => Promise<ActionCall>,
    ): Promise<ActionCall | null> => {
      if (pending !== null) return null;
      setPending(operation);
      setError(null);
      try {
        const result = await task();
        const entry: ActionLogEntry = {
          ...result,
          id: ++seq.current,
          operation,
          occurredAt: new Date().toISOString(),
          source,
        };
        setLog((entries) => [entry, ...entries]);
        return result;
      } catch (failure) {
        const message =
          failure instanceof Error ? failure.message : "La acción falló";
        setError(message);
        const entry: ActionLogEntry = {
          id: ++seq.current,
          operation,
          occurredAt: new Date().toISOString(),
          source,
          status: 0,
          layer: null,
          latencyMs: 0,
        };
        setLog((entries) => [entry, ...entries]);
        return null;
      } finally {
        setPending(null);
      }
    },
    [pending],
  );

  const reset = useCallback(() => {
    setLog([]);
    setError(null);
  }, []);

  return { log, pending, error, run, reset };
}

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { experimentService } from "../services/experimentService.ts";
import {
  manualActionService,
  type EventFeed,
  type MetricSnapshot,
} from "../services/manualActionService.ts";
import type { Experiment } from "../types/experiment.ts";

export interface ManualSession {
  experiments: Experiment[];
  experiment: Experiment | null;
  loadingList: boolean;
  errorList: string | null;
  events: EventFeed | null;
  metrics: MetricSnapshot | null;
  loadingEvents: boolean;
  loadingMetrics: boolean;
}

export interface UseManualExperimentResult extends ManualSession {
  select: (id: string) => void;
  reload: () => Promise<void>;
  start: () => Promise<void>;
  finish: () => Promise<void>;
  refreshEvents: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  currentRole: () => string;
  isRevoked: () => boolean;
}

function pickCurrentRole(events: EventFeed | null): string {
  if (events === null || events.roleChanges.length === 0) return "VIEWER";
  return events.roleChanges[0].payload.added?.[0] ?? "VIEWER";
}

export function useManualExperiment(): UseManualExperimentResult {
  const [params, setParams] = useSearchParams();
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [errorList, setErrorList] = useState<string | null>(null);
  const [events, setEvents] = useState<EventFeed | null>(null);
  const [metrics, setMetrics] = useState<MetricSnapshot | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const experimentIdFromUrl = params.get("experimentId");
  const experiment = useMemo(() => {
    if (experimentIdFromUrl === null) return null;
    return (
      experiments.find((item) => String(item.id) === experimentIdFromUrl) ??
      null
    );
  }, [experimentIdFromUrl, experiments]);

  const fetchExperiments = useCallback(async () => {
    try {
      const list = await experimentService.list();
      setExperiments(list);
      setErrorList(null);
    } catch (failure) {
      setErrorList(
        failure instanceof Error
          ? failure.message
          : "No se pudieron cargar los experimentos",
      );
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await fetchExperiments();
    })();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchExperiments]);

  const reload = useCallback(async () => {
    setLoadingList(true);
    setErrorList(null);
    await fetchExperiments();
  }, [fetchExperiments]);

  const select = useCallback(
    (id: string) => {
      setEvents(null);
      setMetrics(null);
      if (id === "") setParams({}, { replace: true });
      else setParams({ experimentId: id }, { replace: true });
    },
    [setParams],
  );

  const refreshEvents = useCallback(async () => {
    if (experiment === null) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setEvents(
        await manualActionService.events(experiment, controller.signal),
      );
    } catch {
      /* silencio */
    }
  }, [experiment]);

  const refreshMetrics = useCallback(async () => {
    if (experiment === null) return;
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setMetrics(
        await manualActionService.metrics(experiment, controller.signal),
      );
    } catch {
      /* silencio */
    }
  }, [experiment]);

  useEffect(() => {
    if (experiment === null) return;
    void (async () => {
      await refreshEvents();
      await refreshMetrics();
    })();
    // Solo depende del id: refrescar `experiments` no debe re-disparar esto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experiment?.id]);

  const start = useCallback(async () => {
    if (experiment === null) return;
    await manualActionService.start(experiment);
    await fetchExperiments();
  }, [experiment, fetchExperiments]);

  const finish = useCallback(async () => {
    if (experiment === null) return;
    await manualActionService.finish(experiment);
    await fetchExperiments();
  }, [experiment, fetchExperiments]);

  return {
    experiments,
    experiment,
    loadingList,
    errorList,
    events,
    metrics,
    loadingEvents: experiment !== null && events === null,
    loadingMetrics: experiment !== null && metrics === null,
    select,
    reload,
    start,
    finish,
    refreshEvents,
    refreshMetrics,
    currentRole: () => pickCurrentRole(events),
    isRevoked: () => (events?.revokedCount ?? 0) > 0,
  };
}

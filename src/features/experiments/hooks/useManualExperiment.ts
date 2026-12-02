import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import type { LabUser } from "../../authentication/types/auth.ts";
import { experimentService } from "../services/experimentService.ts";
import {
  manualActionService,
  type EventFeed,
  type MetricSnapshot,
} from "../services/manualActionService.ts";
import type { ExperimentCredential } from "../services/experimentExecution.ts";
import type { Experiment } from "../types/experiment.ts";

export interface ManualSession {
  experiments: Experiment[];
  experiment: Experiment | null;
  loadingList: boolean;
  errorList: string | null;
  credentialVerified: LabUser | null;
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
  verify: (credential: ExperimentCredential) => Promise<boolean>;
  refreshEvents: () => Promise<void>;
  refreshMetrics: () => Promise<void>;
  clearCredential: () => void;
  currentRole: () => string;
  isRevoked: () => boolean;
  abortRef: React.MutableRefObject<AbortController | null>;
}

function pickCurrentRole(events: EventFeed | null): string {
  if (events === null || events.roleChanges.length === 0) return "VIEWER";
  const latest = events.roleChanges[0];
  return latest.payload.added?.[0] ?? "VIEWER";
}

export function useManualExperiment(): UseManualExperimentResult {
  const [params, setParams] = useSearchParams();
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [experiment, setExperiment] = useState<Experiment | null>(null);
  const [loadingList, setLoadingList] = useState(true);
  const [errorList, setErrorList] = useState<string | null>(null);
  const [credentialVerified, setCredentialVerified] = useState<LabUser | null>(
    null,
  );
  const [events, setEvents] = useState<EventFeed | null>(null);
  const [metrics, setMetrics] = useState<MetricSnapshot | null>(null);
  const [loadingEvents, setLoadingEvents] = useState(false);
  const [loadingMetrics, setLoadingMetrics] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const credentialRef = useRef<ExperimentCredential | null>(null);

  const loadExperiments = useCallback(async () => {
    setLoadingList(true);
    setErrorList(null);
    try {
      const list = await experimentService.list();
      setExperiments(list);
      const preselectedId = params.get("experimentId");
      if (preselectedId !== null) {
        const found = list.find((item) => String(item.id) === preselectedId);
        if (found) {
          setExperiment(found);
          setParams({ experimentId: preselectedId }, { replace: true });
        }
      }
    } catch (failure) {
      setErrorList(
        failure instanceof Error
          ? failure.message
          : "No se pudieron cargar los experimentos",
      );
    } finally {
      setLoadingList(false);
    }
  }, [params, setParams]);

  useEffect(() => {
    void loadExperiments();
    return () => {
      abortRef.current?.abort();
    };
  }, [loadExperiments]);

  const select = useCallback(
    (id: string) => {
      const found = experiments.find((item) => String(item.id) === id) ?? null;
      setExperiment(found);
      setCredentialVerified(null);
      setEvents(null);
      setMetrics(null);
      credentialRef.current = null;
      if (found === null) {
        setParams({}, { replace: true });
      } else {
        setParams({ experimentId: String(found.id) }, { replace: true });
      }
    },
    [experiments, setParams],
  );

  const refreshEvents = useCallback(async () => {
    if (experiment === null) return;
    setLoadingEvents(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setEvents(
        await manualActionService.events(experiment, controller.signal),
      );
    } catch {
      // silencio: se muestra en el panel
    } finally {
      setLoadingEvents(false);
    }
  }, [experiment]);

  const refreshMetrics = useCallback(async () => {
    if (experiment === null) return;
    setLoadingMetrics(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      setMetrics(
        await manualActionService.metrics(experiment, controller.signal),
      );
    } catch {
      // silencio
    } finally {
      setLoadingMetrics(false);
    }
  }, [experiment]);

  useEffect(() => {
    if (experiment !== null) {
      void refreshEvents();
      void refreshMetrics();
    }
  }, [experiment, refreshEvents, refreshMetrics]);

  const start = useCallback(async () => {
    if (experiment === null) return;
    const updated = await manualActionService.start(experiment);
    setExperiment(updated);
    await loadExperiments();
    await refreshEvents();
  }, [experiment, loadExperiments, refreshEvents]);

  const finish = useCallback(async () => {
    if (experiment === null) return;
    const updated = await manualActionService.finish(experiment);
    setExperiment(updated);
    await loadExperiments();
  }, [experiment, loadExperiments]);

  const verify = useCallback(
    async (credential: ExperimentCredential): Promise<boolean> => {
      if (experiment === null) return false;
      const controller = new AbortController();
      abortRef.current = controller;
      try {
        const { user } = await manualActionService.verifySubject(
          experiment,
          credential,
          controller.signal,
        );
        credentialRef.current = credential;
        setCredentialVerified(user);
        return true;
      } catch {
        setCredentialVerified(null);
        credentialRef.current = null;
        return false;
      }
    },
    [experiment],
  );

  const clearCredential = useCallback(() => {
    if (credentialRef.current !== null) {
      credentialRef.current.email = "";
      credentialRef.current.secret = "";
    }
    credentialRef.current = null;
    setCredentialVerified(null);
  }, []);

  return {
    experiments,
    experiment,
    loadingList,
    errorList,
    credentialVerified,
    events,
    metrics,
    loadingEvents,
    loadingMetrics,
    select,
    reload: loadExperiments,
    start,
    finish,
    verify,
    refreshEvents,
    refreshMetrics,
    clearCredential,
    currentRole: () => pickCurrentRole(events),
    isRevoked: () => (events?.revokedCount ?? 0) > 0,
    abortRef,
  };
}

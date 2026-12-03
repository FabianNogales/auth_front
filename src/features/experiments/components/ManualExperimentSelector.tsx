import { useState } from "react";
import {
  EXPERIMENT_STATUS_LABELS,
  mechanismLabel,
} from "../constants/experiments.ts";
import { ExperimentStatusBadge } from "./ExperimentStatusBadge.tsx";
import styles from "../pages/ManualExperimentPage.module.css";
import type { Experiment } from "../types/experiment.ts";

type PendingAction = "start" | "finish" | "reload";

export function ManualExperimentSelector({
  experiments,
  experiment,
  loading,
  error,
  onSelect,
  onStart,
  onFinish,
  onReload,
}: {
  experiments: Experiment[];
  experiment: Experiment | null;
  loading: boolean;
  error: string | null;
  onSelect: (id: string) => void;
  onStart: () => Promise<void> | void;
  onFinish: () => Promise<void> | void;
  onReload: () => Promise<void> | void;
}) {
  const [pending, setPending] = useState<PendingAction | null>(null);
  const available = experiments.filter(
    (item) => item.status === "PENDING" || item.status === "RUNNING",
  );

  const run = async (key: PendingAction, fn: () => Promise<void> | void) => {
    setPending(key);
    try {
      await fn();
    } finally {
      setPending(null);
    }
  };

  return (
    <section className={styles.page} aria-label="Selector de experimento">
      <div className={styles.field}>
        <label className={styles.label} htmlFor="manual-experiment">
          Experimento
        </label>
        <select
          id="manual-experiment"
          className={styles.select}
          value={experiment?.id ?? ""}
          disabled={loading || pending !== null}
          onChange={(event) => onSelect(event.target.value)}
        >
          <option value="">Selecciona un experimento PENDING/RUNNING</option>
          {available.map((item) => (
            <option key={item.id} value={item.id}>
              #{item.id} · {item.name} · {mechanismLabel(item.mechanism)} ·{" "}
              {EXPERIMENT_STATUS_LABELS[item.status]}
            </option>
          ))}
        </select>
      </div>
      {error !== null && (
        <p role="alert" className={styles.hint}>
          {error}
        </p>
      )}
      {experiment !== null && (
        <div className={styles.grid}>
          <div>
            <ExperimentStatusBadge status={experiment.status} />
          </div>
          {experiment.status === "PENDING" && (
            <button
              type="button"
              className={styles.button}
              disabled={pending !== null}
              onClick={() => void run("start", onStart)}
            >
              {pending === "start" ? "Iniciando…" : "Iniciar experimento"}
            </button>
          )}
          {experiment.status === "RUNNING" && (
            <button
              type="button"
              className={`${styles.button} ${styles.secondary}`}
              disabled={pending !== null}
              onClick={() => void run("finish", onFinish)}
            >
              {pending === "finish" ? "Finalizando…" : "Finalizar experimento"}
            </button>
          )}
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            disabled={loading || pending !== null}
            onClick={() => void run("reload", onReload)}
          >
            {loading || pending === "reload"
              ? "Actualizando…"
              : "Actualizar listado"}
          </button>
        </div>
      )}
    </section>
  );
}

import { useState } from "react";
import { mechanismLabel } from "../constants/experiments.ts";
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
      <div className={styles.toolbar}>
        <h2>Experimentos disponibles</h2>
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
      {error !== null && (
        <p role="alert" className={styles.hint}>
          {error}
        </p>
      )}
      {available.length === 0 && !loading && (
        <p className={styles.hint}>No hay experimentos PENDING o RUNNING.</p>
      )}
      <div className={styles.cardGrid}>
        {available.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`${styles.ticketCard} ${experiment?.id === item.id ? styles.ticketCardSelected : ""}`}
            onClick={() => onSelect(String(item.id))}
            aria-pressed={experiment?.id === item.id}
          >
            <header className={styles.ticketCardHeader}>
              <strong>#{item.id}</strong>
              <ExperimentStatusBadge status={item.status} />
            </header>
            <h3 className={styles.ticketCardTitle}>{item.name}</h3>
            <p className={styles.ticketCardMeta}>
              {mechanismLabel(item.mechanism)}
            </p>
          </button>
        ))}
      </div>
      {experiment !== null && (
        <div className={styles.grid} style={{ marginTop: 16 }}>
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
        </div>
      )}
    </section>
  );
}

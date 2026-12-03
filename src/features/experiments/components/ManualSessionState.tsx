import type { Experiment } from "../types/experiment.ts";
import type { EventFeed } from "../services/manualActionService.ts";
import styles from "../pages/ManualExperimentPage.module.css";

export function ManualSessionState({
  experiment,
  currentRole,
  events,
  isRevoked,
  metricCount,
}: {
  experiment: Experiment;
  currentRole: string;
  events: EventFeed | null;
  isRevoked: boolean;
  metricCount: number;
}) {
  return (
    <section aria-label="Estado de la sesión">
      <h2>Estado de la sesión</h2>
      <div className={styles.grid}>
        <div>
          <span className={styles.label}>Rol actual</span>
          <p>
            <span className={`${styles.badge} ${styles.badgeMuted}`}>
              {currentRole}
            </span>
          </p>
        </div>
        <div>
          <span className={styles.label}>Cambios de rol</span>
          <p>
            <strong>{events?.roleChangesCount ?? 0}</strong>
          </p>
        </div>
        <div>
          <span className={styles.label}>Credencial revocada</span>
          <p>
            {isRevoked ? (
              <span className={`${styles.badge} ${styles.badgeBad}`}>SÍ</span>
            ) : (
              <span className={`${styles.badge} ${styles.badgeOk}`}>NO</span>
            )}
          </p>
        </div>
        <div>
          <span className={styles.label}>Métricas registradas</span>
          <p>
            <strong>{metricCount}</strong>
          </p>
        </div>
      </div>
      <p className={styles.hint}>
        Experimento #{experiment.id} · {experiment.status} ·{" "}
        {experiment.mechanism === "basic"
          ? "Basic no soporta revocación"
          : `Revocable: ${experiment.mechanism}`}
      </p>
    </section>
  );
}

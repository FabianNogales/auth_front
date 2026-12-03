import { useEffect } from "react";
import type { ActionCall } from "../services/manualActionService.ts";
import styles from "../pages/ManualExperimentPage.module.css";

export function ResultModal({
  result,
  label,
  onClose,
}: {
  result: ActionCall;
  label: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const isOk = result.status >= 200 && result.status < 300;

  return (
    <div
      className={styles.modal}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className={styles.modalBody}>
        <div className={styles.modalHeader}>
          <h3>{label}</h3>
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            onClick={onClose}
          >
            Cerrar
          </button>
        </div>
        <p className={isOk ? styles.statusOk : styles.statusBad}>
          HTTP <strong>{result.status || "—"}</strong> · {result.latencyMs} ms
          {result.layer !== null && (
            <>
              {" "}
              · capa <strong>{result.layer}</strong>
            </>
          )}
          {isOk ? " ✓" : " ✗"}
        </p>
        <pre>{JSON.stringify(result.body ?? { ok: true }, null, 2)}</pre>
      </div>
    </div>
  );
}

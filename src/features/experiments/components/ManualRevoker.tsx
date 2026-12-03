import { useState } from "react";
import styles from "../pages/ManualExperimentPage.module.css";

export function ManualRevoker({
  disabled,
  isBasic,
  alreadyRevoked,
  onRevoke,
}: {
  disabled: boolean;
  isBasic: boolean;
  alreadyRevoked: boolean;
  onRevoke: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section aria-label="Revocación de la credencial">
      <h2>Revocación</h2>
      {isBasic ? (
        <p className={styles.hint}>
          Basic no tiene token revocable. Esta acción está deshabilitada.
        </p>
      ) : (
        <>
          <p className={styles.hint}>
            Revoca la credencial del sujeto con{" "}
            <code>POST /auth/{"{mec}"}/revoke</code> incluyendo{" "}
            <code>X-Experiment-Id</code>.
          </p>
          <button
            type="button"
            className={`${styles.button} ${styles.danger}`}
            disabled={disabled || pending || alreadyRevoked}
            onClick={async () => {
              setPending(true);
              setError(null);
              try {
                await onRevoke();
              } catch (e) {
                setError(e instanceof Error ? e.message : "No se pudo revocar");
              } finally {
                setPending(false);
              }
            }}
          >
            {alreadyRevoked
              ? "Credencial ya revocada"
              : pending
                ? "Revocando…"
                : "Revocar credencial del sujeto"}
          </button>
          {error !== null && (
            <p role="alert" className={styles.hint}>
              {error}
            </p>
          )}
        </>
      )}
    </section>
  );
}

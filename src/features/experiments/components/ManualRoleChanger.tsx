import { useState } from "react";
import styles from "../pages/ManualExperimentPage.module.css";

const ROLES = ["VIEWER", "EDITOR", "ADMIN"] as const;

export function ManualRoleChanger({
  disabled,
  currentRole,
  onChange,
}: {
  disabled: boolean;
  currentRole: string;
  onChange: (role: string) => Promise<void>;
}) {
  const [role, setRole] = useState("EDITOR");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <section aria-label="Cambio de rol">
      <h2>Cambio de rol</h2>
      <p className={styles.hint}>
        Rol actual: <strong>{currentRole}</strong>. El cambio se registra en{" "}
        <code>POST /experiments/{"{id}"}/privileges</code>.
      </p>
      <div className={styles.grid}>
        <select
          className={styles.select}
          value={role}
          onChange={(e) => setRole(e.target.value)}
          disabled={disabled || pending}
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.button}
          disabled={disabled || pending || role === currentRole}
          onClick={async () => {
            setPending(true);
            setError(null);
            try {
              await onChange(role);
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "No se pudo cambiar el rol",
              );
            } finally {
              setPending(false);
            }
          }}
        >
          {pending ? "Cambiando…" : "Cambiar rol"}
        </button>
      </div>
      {error !== null && (
        <p role="alert" className={styles.hint}>
          {error}
        </p>
      )}
    </section>
  );
}

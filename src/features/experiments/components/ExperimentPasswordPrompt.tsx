import { useState } from "react";
import styles from "./ExperimentPasswordPrompt.module.css";

export function ExperimentPasswordPrompt({
  testUserEmail,
  onCancel,
  onSubmit,
}: {
  testUserEmail: string;
  onCancel: () => void;
  onSubmit: (password: string) => void | Promise<void>;
}) {
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  return (
    <div
      className={styles.prompt}
      role="region"
      aria-label="Password del test user"
    >
      <p>
        El password por defecto no coincide para{" "}
        <strong>{testUserEmail}</strong>. Ingresá el password real de ese
        usuario.
      </p>
      <div className={styles.row}>
        <input
          type="password"
          autoComplete="off"
          placeholder="Password del test user"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-label="Password del test user"
        />
        <button
          type="button"
          disabled={!password || submitting}
          onClick={async () => {
            setSubmitting(true);
            try {
              await onSubmit(password);
            } finally {
              setSubmitting(false);
            }
          }}
        >
          {submitting ? "Verificando…" : "Reintentar"}
        </button>
        <button type="button" onClick={onCancel} disabled={submitting}>
          Cancelar
        </button>
      </div>
    </div>
  );
}

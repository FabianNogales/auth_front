import { useEffect, useState } from "react";
import { useLabCredential } from "../hooks/useLabCredential.ts";
import { ExperimentPasswordPrompt } from "./ExperimentPasswordPrompt.tsx";
import type { Experiment } from "../types/experiment.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import type { ExperimentCredential } from "../services/experimentExecution.ts";
import styles from "../pages/ExperimentsPage.module.css";

export type Scenario = "authentication" | "revocation" | "battery";

export function ExecuteExperimentForm({
  experiment,
  testUser,
  busy,
  onRun,
  onCancel,
}: {
  experiment: Experiment;
  testUser: LabUser | null;
  busy: boolean;
  onRun: (credential: ExperimentCredential) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [scenario, setScenario] = useState<Scenario>("authentication");
  const [submitting, setSubmitting] = useState(false); // NUEVO ESTADO LOCAL
  const lab = useLabCredential(experiment, testUser);

  useEffect(() => {
    if (testUser === null) return;
    void lab.generate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [experiment.id, testUser?.id]);

  // Incluimos submitting en el estado pending
  const pending = busy || lab.pending || submitting;
  const canStart = lab.credential !== null && !pending && !lab.needsPassword;

  return (
    <form
      className={styles.form}
      noValidate
      autoComplete="off"
      onSubmit={async (event) => {
        // Ahora es async
        event.preventDefault();
        if (!canStart || lab.credential === null) return;

        setSubmitting(true); // Activa el loading al instante
        try {
          await onRun({
            email: lab.credential.email,
            secret: lab.credential.secret,
            scenario,
          });
        } finally {
          setSubmitting(false); // Lo apaga cuando termina (éxito o error)
        }
      }}
    >
      <h2>Ejecutar: {experiment.name}</h2>
      <p className={styles.hint}>
        {experiment.mechanism.toUpperCase()} · Listado de tickets. La credencial
        se genera automáticamente para el usuario de prueba.
      </p>

      {lab.pending && <p role="status">Generando credencial…</p>}
      {lab.credential !== null && !lab.pending && (
        <p className={styles.hint}>
          ✓ Credencial lista ({lab.credential.source}) para{" "}
          {lab.credential.email}
        </p>
      )}
      {lab.needsPassword && testUser !== null && (
        <ExperimentPasswordPrompt
          testUserEmail={testUser.email}
          onCancel={() => {
            lab.reset();
            onCancel();
          }}
          onSubmit={async (pw) => {
            await lab.submitPassword(pw);
          }}
        />
      )}
      {lab.error !== null && (
        <p role="alert" className={styles.error}>
          {lab.error}
        </p>
      )}
      {testUser === null && (
        <p role="alert" className={styles.error}>
          Este experimento no tiene usuario de prueba configurado.
        </p>
      )}

      <fieldset className={styles.fields} disabled={pending}>
        <div className={styles.field}>
          <label htmlFor="experiment-scenario">Escenario de la ejecución</label>
          <select
            id="experiment-scenario"
            value={scenario}
            onChange={(event) => setScenario(event.target.value as Scenario)}
          >
            <option value="authentication">
              Autenticación: credencial válida y alterada
            </option>
            {experiment.mechanism !== "basic" && (
              <option value="revocation">
                Revocación real de la credencial de prueba
              </option>
            )}
            <option value="battery">
              {experiment.mechanism === "basic"
                ? "Mapa completa (36 métricas, 3 cambios de rol, sin revocación)"
                : "Mapa completa (48 métricas, 3 cambios de rol + revoke)"}
            </option>
          </select>
        </div>
      </fieldset>

      {scenario === "battery" ? (
        <p className={styles.hint}>
          {experiment.mechanism === "basic"
            ? "Se ejecutarán 36 métricas en 3 fases (VIEWER → EDITOR → ADMIN). Basic no soporta revocación."
            : "Se ejecutarán 48 métricas en 4 fases (VIEWER → EDITOR → ADMIN → revocación). Duración: 15–30 segundos."}
        </p>
      ) : (
        <p className={styles.hint}>
          {scenario === "revocation"
            ? "Se enviará una solicitud válida, se revocará la credencial generada y se repetirá. La credencial quedará inutilizable."
            : "Se realizarán dos solicitudes: una con credencial válida y otra alterada."}
        </p>
      )}

      <div className={styles.actions}>
        <button type="submit" disabled={!canStart}>
          {submitting
            ? "Ejecutando…"
            : pending
              ? "Preparando…"
              : "Iniciar experimento"}
        </button>
        <button
          type="button"
          className={styles.secondary}
          disabled={pending}
          onClick={() => {
            lab.reset();
            onCancel();
          }}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

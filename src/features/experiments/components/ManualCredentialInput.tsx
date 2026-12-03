import { useEffect } from "react";
import { useLabCredential } from "../hooks/useLabCredential.ts";
import { ExperimentPasswordPrompt } from "./ExperimentPasswordPrompt.tsx";
import type { Experiment } from "../types/experiment.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import type { LabCredential } from "../../authentication/services/labCredentialService.ts";
import styles from "../pages/ManualExperimentPage.module.css";

export function ManualCredentialInput({
  experiment,
  testUser,
  onReady,
}: {
  experiment: Experiment;
  testUser: LabUser | null;
  onReady: (credential: LabCredential | null) => void;
}) {
  const {
    credential,
    pending,
    error,
    needsPassword,
    generate,
    submitPassword,
    reset,
  } = useLabCredential(experiment, testUser);

  useEffect(() => {
    void generate();
  }, [generate]);

  useEffect(() => {
    onReady(credential);
  }, [credential, onReady]);

  return (
    <section aria-label="Credencial del sujeto">
      <h2>Credencial del sujeto</h2>
      {pending && (
        <p role="status">Generando credencial para {testUser?.email ?? "…"}…</p>
      )}
      {credential !== null && !pending && (
        <p>
          ✓ Credencial lista ({credential.source}) ·{" "}
          {testUser?.name ?? credential.email}
        </p>
      )}
      {needsPassword && testUser !== null && (
        <ExperimentPasswordPrompt
          testUserEmail={testUser.email}
          onCancel={() => {
            reset();
            onReady(null);
          }}
          onSubmit={async (pw) => {
            await submitPassword(pw);
          }}
        />
      )}
      {error !== null && (
        <p role="alert" className={styles.hint}>
          {error}
        </p>
      )}
      {testUser === null && (
        <p role="alert" className={styles.hint}>
          Este experimento no tiene usuario de prueba configurado.
        </p>
      )}
    </section>
  );
}

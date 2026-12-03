import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useManualExperiment } from "../hooks/useManualExperiment.ts";
import {
  manualActionService,
  type ActionCall,
} from "../services/manualActionService.ts";
import { ManualExperimentSelector } from "../components/ManualExperimentSelector.tsx";
import { ManualCredentialInput } from "../components/ManualCredentialInput.tsx";
import { ManualSessionState } from "../components/ManualSessionState.tsx";
import { ManualRoleChanger } from "../components/ManualRoleChanger.tsx";
import { ManualRevoker } from "../components/ManualRevoker.tsx";
import { ManualMetricsLive } from "../components/ManualMetricsLive.tsx";
import { TicketCardList } from "../components/TicketCardList.tsx";
import { TicketActionBar } from "../components/TicketActionBar.tsx";
import { ResultModal } from "../components/ResultModal.tsx";
import { useUserNames } from "../../users/hooks/useUserNames.ts";
import tableStyles from "../../../shared/styles/dataTable.module.css";
import type { Ticket } from "../../tickets/types/ticket.ts";
import type { LabCredential } from "../../authentication/services/labCredentialService.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import styles from "./ManualExperimentPage.module.css";

interface ModalState {
  result: ActionCall;
  label: string;
}

export function ManualExperimentPage() {
  const manual = useManualExperiment();
  const { users } = useUserNames();
  const queryClient = useQueryClient();

  const [credential, setCredential] = useState<LabCredential | null>(null);
  const [selectedTicketId, setSelectedTicketId] = useState<number | null>(null);
  const [creatingTicket, setCreatingTicket] = useState(false);
  const [modal, setModal] = useState<ModalState | null>(null);

  const experiment = manual.experiment;
  const testUser: LabUser | null =
    experiment?.test_user_id == null
      ? null
      : (users.data?.find(
          (u) => String(u.id) === String(experiment.test_user_id),
        ) ?? null);

  const disabled =
    credential === null ||
    experiment === null ||
    experiment.status !== "RUNNING";

  const nameOf = useCallback(
    (id: number | null): string => {
      if (id === null) return "—";
      const user = users.data?.find((u) => String(u.id) === String(id));
      return user?.name ?? `#${id}`;
    },
    [users.data],
  );

  // Query key estable por (experimento, origen de credencial, email del sujeto).
  // El `secret` NO entra en la key a propósito: no queremos hashes de tokens
  // en devtools y el listado no depende del token, solo del rol (que sí se
  // invalida explícitamente cuando se cambia desde ManualRoleChanger).
  const ticketsQueryKey = useMemo(
    () =>
      [
        "manual-tickets",
        experiment?.id ?? null,
        credential?.source ?? null,
        credential?.email ?? null,
      ] as const,
    [experiment?.id, credential?.source, credential?.email],
  );

  const fetchTickets = useCallback(async (): Promise<Ticket[]> => {
    if (credential === null || experiment === null) return [];
    const result = await manualActionService.getTickets(
      experiment,
      credential,
      new AbortController().signal,
    );
    if (result.status >= 400) {
      throw new Error(`GET /tickets respondió ${result.status}`);
    }
    return Array.isArray(result.body) ? (result.body as Ticket[]) : [];
  }, [credential, experiment]);

  const ticketsQuery = useQuery({
    queryKey: ticketsQueryKey,
    queryFn: fetchTickets,
    enabled: credential !== null && experiment?.status === "RUNNING",
    retry: false,
  });

  const tickets = ticketsQuery.data ?? [];
  // Derivado: si el ticket ya no está en la lista (porque se borró o se
  // cambió de experimento), la barra de acciones desaparece sola.
  const selectedTicket: Ticket | null =
    selectedTicketId === null
      ? null
      : (tickets.find((t) => t.id === selectedTicketId) ?? null);

  const createTestTicket = useCallback(
    async (closed: boolean) => {
      if (experiment === null) return;
      setCreatingTicket(true);
      try {
        await manualActionService.createTestTicket(
          experiment,
          closed,
          new AbortController().signal,
        );
        await queryClient.invalidateQueries({ queryKey: ticketsQueryKey });
      } finally {
        setCreatingTicket(false);
      }
    },
    [experiment, queryClient, ticketsQueryKey],
  );

  const afterTicketMutation = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ticketsQueryKey });
    void manual.refreshMetrics();
    void manual.refreshEvents();
  }, [queryClient, ticketsQueryKey, manual]);

  return (
    <main className={`${tableStyles.stack} ${styles.page}`}>
      <header>
        <h1>Experimentos manuales</h1>
        <p className={styles.hint}>
          Inicia un experimento, opera acciones del sujeto paso a paso y observá
          el efecto del cambio de rol / revocación.
        </p>
      </header>

      <section className={tableStyles.panel}>
        <ManualExperimentSelector
          experiments={manual.experiments}
          experiment={experiment}
          loading={manual.loadingList}
          error={manual.errorList}
          onSelect={(id) => {
            setSelectedTicketId(null);
            setCredential(null);
            manual.select(id);
          }}
          onStart={() => void manual.start()}
          onFinish={() => void manual.finish()}
          onReload={() => void manual.reload()}
        />
      </section>

      {experiment !== null && (
        <>
          <section className={tableStyles.panel}>
            <ManualCredentialInput
              experiment={experiment}
              testUser={testUser}
              onReady={setCredential}
            />
          </section>

          <section className={tableStyles.panel}>
            <ManualSessionState
              experiment={experiment}
              currentRole={manual.currentRole()}
              events={manual.events}
              isRevoked={manual.isRevoked()}
              metricCount={manual.metrics?.metrics?.length ?? 0}
            />
          </section>

          {credential !== null && (
            <section className={tableStyles.panel}>
              <TicketCardList
                tickets={tickets}
                loading={ticketsQuery.isFetching}
                error={
                  ticketsQuery.error instanceof Error
                    ? ticketsQuery.error.message
                    : null
                }
                selectedId={selectedTicketId}
                onSelect={(ticket) => setSelectedTicketId(ticket.id)}
                onRefresh={() => void ticketsQuery.refetch()}
                onCreate={createTestTicket}
                creating={creatingTicket}
                nameOf={nameOf}
              />
            </section>
          )}

          {selectedTicket !== null &&
            credential !== null &&
            experiment !== null && (
              <section className={tableStyles.panel}>
                <TicketActionBar
                  ticket={selectedTicket}
                  experiment={experiment}
                  credential={credential}
                  onResult={(result, label) => setModal({ result, label })}
                  onMutate={afterTicketMutation}
                  onClearSelection={() => setSelectedTicketId(null)}
                />
              </section>
            )}

          <section className={tableStyles.panel}>
            <ManualRoleChanger
              disabled={disabled}
              currentRole={manual.currentRole()}
              onChange={async (role) => {
                await manualActionService.changeRole(experiment, role);
                await manual.refreshEvents();
                await manual.refreshMetrics();
                await queryClient.invalidateQueries({
                  queryKey: ticketsQueryKey,
                });
              }}
            />
          </section>

          <section className={tableStyles.panel}>
            <ManualRevoker
              disabled={disabled}
              isBasic={experiment.mechanism === "basic"}
              alreadyRevoked={manual.isRevoked()}
              onRevoke={async () => {
                if (credential === null) return;
                await manualActionService.revokeCredential(
                  experiment,
                  credential,
                  new AbortController().signal,
                );
                await manual.refreshEvents();
                await manual.refreshMetrics();
              }}
            />
          </section>

          <section className={tableStyles.panel}>
            <ManualMetricsLive
              metrics={manual.metrics?.metrics ?? []}
              loading={manual.loadingMetrics}
              onRefresh={() => void manual.refreshMetrics()}
            />
          </section>

          {modal !== null && (
            <ResultModal
              result={modal.result}
              label={modal.label}
              onClose={() => setModal(null)}
            />
          )}
        </>
      )}
    </main>
  );
}

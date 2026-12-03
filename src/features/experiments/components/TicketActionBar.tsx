import { useState } from "react";
import {
  manualActionService,
  type ActionCall,
} from "../services/manualActionService.ts";
import {
  TICKET_STATUSES,
  TICKET_STATUS_LABELS,
} from "../../tickets/constants/ticketStatus.ts";
import type { Ticket, TicketStatus } from "../../tickets/types/ticket.ts";
import type { LabCredential } from "../../authentication/services/labCredentialService.ts";
import type { Experiment } from "../types/experiment.ts";
import styles from "../pages/ManualExperimentPage.module.css";

type ActionKey =
  | "get"
  | "history"
  | "views"
  | "escalations"
  | "update"
  | "assign"
  | "escalate"
  | "status"
  | "delete";

const MUTATION_KEYS: ActionKey[] = [
  "update",
  "assign",
  "escalate",
  "status",
  "delete",
];

export function TicketActionBar({
  ticket,
  experiment,
  credential,
  onResult,
  onMutate,
  onClearSelection,
}: {
  ticket: Ticket;
  experiment: Experiment;
  credential: LabCredential;
  onResult: (result: ActionCall, label: string) => void;
  onMutate: () => void;
  onClearSelection: () => void;
}) {
  const [pending, setPending] = useState<ActionKey | null>(null);
  const [status, setStatus] = useState<TicketStatus>("IN_PROGRESS");
  const [editingTitle, setEditingTitle] = useState("");

  const run = async (
    key: ActionKey,
    label: string,
    fn: () => Promise<ActionCall>,
  ) => {
    setPending(key);
    try {
      const result = await fn();
      onResult(result, label);
      if (
        result.status >= 200 &&
        result.status < 300 &&
        MUTATION_KEYS.includes(key)
      ) {
        if (key === "delete") onClearSelection();
        onMutate();
      }
    } catch (error) {
      onResult(
        {
          status: 0,
          layer: null,
          body: error instanceof Error ? error.message : "Error inesperado",
          latencyMs: 0,
        },
        label,
      );
    } finally {
      setPending(null);
    }
  };

  const busy = pending !== null;

  return (
    <section aria-label={`Acciones sobre el ticket #${ticket.id}`}>
      <div className={styles.toolbar}>
        <h2>
          Acciones sobre #{ticket.id} — {ticket.title}
        </h2>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          onClick={onClearSelection}
          disabled={busy}
        >
          Cerrar acciones
        </button>
      </div>

      <div className={styles.buttonGroup}>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={busy}
          onClick={() =>
            run("get", "Ver detalle", () =>
              manualActionService.getTicket(
                experiment,
                credential,
                ticket.id,
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "get" ? "…" : "Ver detalle"}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={busy}
          onClick={() =>
            run("history", "Ver historial", () =>
              manualActionService.getTicketHistory(
                experiment,
                credential,
                ticket.id,
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "history" ? "…" : "Ver historial"}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={busy}
          onClick={() =>
            run("views", "Ver visitas", () =>
              manualActionService.getTicketViews(
                experiment,
                credential,
                ticket.id,
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "views" ? "…" : "Ver visitas"}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.secondary}`}
          disabled={busy}
          onClick={() =>
            run("escalations", "Ver escalaciones", () =>
              manualActionService.getTicketEscalations(
                experiment,
                credential,
                ticket.id,
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "escalations" ? "…" : "Ver escalaciones"}
        </button>
      </div>

      <div className={styles.buttonGroup}>
        <input
          className={styles.input}
          placeholder="Nuevo título para editar"
          value={editingTitle}
          onChange={(e) => setEditingTitle(e.target.value)}
          disabled={busy}
          aria-label="Nuevo título del ticket"
        />
        <button
          type="button"
          className={styles.button}
          disabled={busy || !editingTitle.trim()}
          onClick={() =>
            run("update", "Editar ticket", () =>
              manualActionService.updateTicket(
                experiment,
                credential,
                ticket.id,
                { title: editingTitle.trim() },
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "update" ? "…" : "Editar ticket"}
        </button>
        <button
          type="button"
          className={styles.button}
          disabled={busy || experiment.test_user_id === null}
          onClick={() =>
            run("assign", "Asignar al sujeto", () =>
              manualActionService.assignTicket(
                experiment,
                credential,
                ticket.id,
                Number(experiment.test_user_id),
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "assign" ? "…" : "Asignar al sujeto"}
        </button>
        <button
          type="button"
          className={styles.button}
          disabled={busy}
          onClick={() =>
            run("escalate", "Escalar a ADMIN", () =>
              manualActionService.escalateTicket(
                experiment,
                credential,
                ticket.id,
                { to_role: "ADMIN" },
                new AbortController().signal,
              ),
            )
          }
        >
          {pending === "escalate" ? "…" : "Escalar a ADMIN"}
        </button>
      </div>

      <div className={styles.buttonGroup}>
        <select
          className={styles.select}
          value={status}
          onChange={(e) => setStatus(e.target.value as TicketStatus)}
          disabled={busy}
          aria-label="Nuevo estado del ticket"
        >
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TICKET_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.button}
          disabled={busy}
          onClick={() =>
            run(
              "status",
              `Cambiar estado a ${TICKET_STATUS_LABELS[status]}`,
              () =>
                manualActionService.changeTicketStatus(
                  experiment,
                  credential,
                  ticket.id,
                  status,
                  new AbortController().signal,
                ),
            )
          }
        >
          {pending === "status"
            ? "…"
            : `Cambiar estado a ${TICKET_STATUS_LABELS[status]}`}
        </button>
        <button
          type="button"
          className={`${styles.button} ${styles.danger}`}
          disabled={busy}
          onClick={() => {
            if (!window.confirm(`¿Eliminar el ticket #${ticket.id}?`)) return;
            void run("delete", "Eliminar ticket", () =>
              manualActionService.deleteTicket(
                experiment,
                credential,
                ticket.id,
                new AbortController().signal,
              ),
            );
          }}
        >
          {pending === "delete" ? "…" : "Eliminar ticket"}
        </button>
      </div>
    </section>
  );
}

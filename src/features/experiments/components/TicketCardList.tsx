import { useState } from "react";
import { TicketCard } from "./TicketCard.tsx";
import type { Ticket } from "../../tickets/types/ticket.ts";
import styles from "../pages/ManualExperimentPage.module.css";

export function TicketCardList({
  tickets,
  loading,
  error,
  selectedId,
  onSelect,
  onRefresh,
  onCreate,
  creating,
  nameOf,
}: {
  tickets: Ticket[];
  loading: boolean;
  error: string | null;
  selectedId: number | null;
  onSelect: (ticket: Ticket) => void;
  onRefresh: () => void;
  onCreate: (closed: boolean) => Promise<void>;
  creating: boolean;
  nameOf: (id: number | null) => string;
}) {
  const [creatingKind, setCreatingKind] = useState<"open" | "closed" | null>(
    null,
  );

  return (
    <section aria-label="Tickets del experimento">
      <div className={styles.toolbar}>
        <h2>Tickets</h2>
        <div className={styles.buttonGroup}>
          <button
            type="button"
            className={styles.button}
            disabled={creating || creatingKind !== null}
            onClick={async () => {
              setCreatingKind("open");
              try {
                await onCreate(false);
              } finally {
                setCreatingKind(null);
              }
            }}
          >
            {creatingKind === "open" ? "Creando…" : "+ Crear ticket de prueba"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            disabled={creating || creatingKind !== null}
            onClick={async () => {
              setCreatingKind("closed");
              try {
                await onCreate(true);
              } finally {
                setCreatingKind(null);
              }
            }}
          >
            {creatingKind === "closed" ? "Creando…" : "+ Crear ticket CLOSED"}
          </button>
          <button
            type="button"
            className={`${styles.button} ${styles.secondary}`}
            disabled={loading || creatingKind !== null}
            onClick={onRefresh}
          >
            {loading ? "Actualizando…" : "Refrescar lista"}
          </button>
        </div>
      </div>
      {error !== null && (
        <p role="alert" className={styles.hint}>
          {error}
        </p>
      )}
      {loading && tickets.length === 0 && (
        <p role="status" className={styles.hint}>
          Cargando tickets…
        </p>
      )}
      {!loading && tickets.length === 0 && error === null && (
        <p className={styles.hint}>No hay tickets todavía.</p>
      )}
      <div className={styles.cardGrid}>
        {tickets.map((ticket) => (
          <TicketCard
            key={ticket.id}
            ticket={ticket}
            selected={selectedId === ticket.id}
            onSelect={() => onSelect(ticket)}
            nameOf={nameOf}
          />
        ))}
      </div>
    </section>
  );
}

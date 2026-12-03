import { TICKET_STATUS_LABELS } from "../../tickets/constants/ticketStatus.ts";
import { TICKET_PRIORITY_LABELS } from "../../tickets/constants/ticketPriority.ts";
import { assignedLabel } from "../../tickets/utils/assignedLabel.ts";
import type { Ticket, TicketStatus } from "../../tickets/types/ticket.ts";
import styles from "../pages/ManualExperimentPage.module.css";

function statusClass(status: TicketStatus): string {
  switch (status) {
    case "OPEN":
      return styles.badgeOpen;
    case "IN_PROGRESS":
      return styles.badgeInProgress;
    case "ESCALATED":
      return styles.badgeEscalated;
    case "RESOLVED":
      return styles.badgeResolved;
    case "CLOSED":
      return styles.badgeClosed;
  }
}

export function TicketCard({
  ticket,
  selected,
  onSelect,
  nameOf,
}: {
  ticket: Ticket;
  selected: boolean;
  onSelect: () => void;
  nameOf: (id: number | null) => string;
}) {
  return (
    <button
      type="button"
      className={`${styles.ticketCard} ${selected ? styles.ticketCardSelected : ""}`}
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Ticket #${ticket.id} — ${ticket.title}`}
    >
      <header className={styles.ticketCardHeader}>
        <strong>#{ticket.id}</strong>
        <span className={`${styles.badge} ${statusClass(ticket.status)}`}>
          {TICKET_STATUS_LABELS[ticket.status]}
        </span>
      </header>
      <h3 className={styles.ticketCardTitle}>{ticket.title}</h3>
      <p className={styles.ticketCardMeta}>
        Prioridad: {TICKET_PRIORITY_LABELS[ticket.priority]}
      </p>
      <p className={styles.ticketCardMeta}>{assignedLabel(ticket, nameOf)}</p>
    </button>
  );
}

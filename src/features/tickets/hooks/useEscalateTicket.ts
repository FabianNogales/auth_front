import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import type { EscalateTicketValues } from "../schemas/escalateTicketSchema.ts";
import {
  ROLE_NOT_FOUND_MESSAGE,
  ticketsService,
} from "../services/ticketsService.ts";
import { ticketsQueryKey } from "./useTickets.ts";

export function useEscalateTicket(ticketId: number) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (values: EscalateTicketValues) => {
      const note = values.note.trim();

      return ticketsService.escalate(sessionHeaders(), ticketId, {
        to_role: values.to_role,
        ...(note === "" ? {} : { note }),
      });
    },
    onSuccess: async (updated) => {
      client.setQueryData(["ticket", ticketId], updated);
      toast.success("Ticket escalado correctamente");
      await Promise.all([
        client.invalidateQueries({ queryKey: ticketsQueryKey }),
        client.invalidateQueries({ queryKey: ["ticket-history", ticketId] }),
      ]);
    },
    onError: (error: Error) => {
      // "El rol seleccionado no existe" se muestra junto al selector.
      if (error.message !== ROLE_NOT_FOUND_MESSAGE) {
        toast.error(error.message);
      }
    },
  });
}

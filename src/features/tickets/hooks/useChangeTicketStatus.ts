import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { isApiError } from "../../../shared/services/ApiError.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { ticketsService } from "../services/ticketsService.ts";
import type { TicketStatus } from "../types/ticket.ts";
import { ticketsQueryKey } from "./useTickets.ts";

export function useChangeTicketStatus(ticketId: number) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (status: TicketStatus) =>
      ticketsService.changeStatus(sessionHeaders(), ticketId, status),
    onSuccess: async (updated) => {
      client.setQueryData(["ticket", ticketId], updated);
      toast.success("Estado actualizado correctamente");
      await Promise.all([
        client.invalidateQueries({ queryKey: ticketsQueryKey }),
        client.invalidateQueries({ queryKey: ["ticket-history", ticketId] }),
      ]);
    },
    onError: (error: Error) => {
      if (!(isApiError(error) && error.isValidation)) {
        toast.error(error.message);
      }
    },
  });
}

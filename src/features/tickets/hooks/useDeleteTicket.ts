import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { ticketsService } from "../services/ticketsService.ts";
import { ticketsQueryKey } from "./useTickets.ts";

export function useDeleteTicket(ticketId: number) {
  const client = useQueryClient();

  return useMutation({
    mutationFn: () => ticketsService.remove(sessionHeaders(), ticketId),
    onSuccess: async () => {
      toast.success("Ticket eliminado correctamente");
      client.removeQueries({ queryKey: ["ticket", ticketId] });
      await client.invalidateQueries({ queryKey: ticketsQueryKey });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

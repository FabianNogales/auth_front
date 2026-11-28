import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import type { CreateTicketValues } from "../schemas/createTicketSchema.ts";
import { ticketsService } from "../services/ticketsService.ts";
import { ticketsQueryKey } from "./useTickets.ts";

export function useCreateTicket() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: (values: CreateTicketValues) => {
      const description = values.description.trim();

      return ticketsService.create(sessionHeaders(), {
        title: values.title,
        ...(description === "" ? {} : { description }),
      });
    },
    onSuccess: async () => {
      toast.success("Ticket creado correctamente");
      await client.invalidateQueries({ queryKey: ticketsQueryKey });
    },
    onError: (error: Error) => {
      toast.error(error.message);
    },
  });
}

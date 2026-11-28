import { useQuery } from "@tanstack/react-query";
import { useSessionStore } from "../../authentication/hooks/useSessionStore.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { ticketsService } from "../services/ticketsService.ts";

export const ticketsQueryKey = ["tickets"] as const;

export function useTickets() {
  const isAuthenticated = useSessionStore((state) => state.mechanism !== null);

  return useQuery({
    queryKey: ticketsQueryKey,
    queryFn: () => ticketsService.list(sessionHeaders()),
    enabled: isAuthenticated,
  });
}

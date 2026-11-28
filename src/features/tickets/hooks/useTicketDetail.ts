import { useQuery } from "@tanstack/react-query";
import { useSessionStore } from "../../authentication/hooks/useSessionStore.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { ticketsService } from "../services/ticketsService.ts";

function run<T>(
  isAuthenticated: boolean,
  id: number | null,
  call: (headers: Record<string, string>, id: number) => Promise<T>,
): Promise<T> {
  if (!isAuthenticated || id === null) {
    return Promise.reject(new Error("No hay una sesión activa."));
  }
  return call(sessionHeaders(), id);
}

function newestFirst<T extends { id: number }>(
  items: T[],
  dateOf: (item: T) => string,
): T[] {
  return [...items].sort(
    (a, b) => Date.parse(dateOf(b)) - Date.parse(dateOf(a)) || b.id - a.id,
  );
}

export function useTicketDetail(id: number | null) {
  const isAuthenticated = useSessionStore((state) => state.mechanism !== null);
  const ready = isAuthenticated && id !== null;

  // Cada GET /tickets/{id} registra una vista en el back: sin refetch automático
  // y sin caché entre visitas, para que "una consulta = una entrada".
  const ticket = useQuery({
    queryKey: ["ticket", id],
    queryFn: () => run(isAuthenticated, id, ticketsService.get),
    enabled: ready,
    retry: false,
    refetchOnWindowFocus: false,
    gcTime: 0,
  });

  // Se piden después del ticket para que la vista recién registrada ya esté.
  const history = useQuery({
    queryKey: ["ticket-history", id],
    queryFn: () => run(isAuthenticated, id, ticketsService.history),
    enabled: ready && ticket.isSuccess,
    select: (entries) => newestFirst(entries, (entry) => entry.created_at),
    gcTime: 0,
  });

  const views = useQuery({
    queryKey: ["ticket-views", id],
    queryFn: () => run(isAuthenticated, id, ticketsService.views),
    enabled: ready && ticket.isSuccess,
    select: (items) => newestFirst(items, (item) => item.viewed_at),
    gcTime: 0,
  });

  const createdAt =
    history.data?.find((entry) => entry.action === "created")?.created_at ??
    null;

  return { ticket, history, views, createdAt };
}

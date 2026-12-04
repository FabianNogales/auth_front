import { ApiError, toApiError } from "../../../shared/services/ApiError.ts";
import type {
  CreateTicketInput,
  EscalateTicketInput,
  Ticket,
  TicketHistoryEntry,
  TicketStatus,
  TicketView,
} from "../types/ticket.ts";
import { httpClient } from "../../../shared/services/httpClient.ts";

export const ROLE_NOT_FOUND_MESSAGE = "El rol seleccionado no existe";
export const FORBIDDEN_MESSAGE =
  "No tienes permiso para realizar esta acción con tu rol actual.";

/** Igual que toApiError, pero con un mensaje claro cuando el backend responde 403. */
function toTicketError(error: unknown, fallback: string): ApiError {
  const apiError = toApiError(error, fallback);
  if (apiError.isForbidden) {
    return new ApiError(FORBIDDEN_MESSAGE, {
      status: apiError.status,
      errors: apiError.errors,
      cause: apiError,
    });
  }
  return apiError;
}

export const ticketsService = {
  async list(headers: Record<string, string>): Promise<Ticket[]> {
    try {
      return (await httpClient.get<Ticket[]>("/tickets", { headers })).data;
    } catch (error) {
      throw toApiError(error, "No se pudieron cargar los tickets.");
    }
  },

  async create(
    headers: Record<string, string>,
    input: CreateTicketInput,
  ): Promise<Ticket> {
    try {
      return (await httpClient.post<Ticket>("/tickets", input, { headers }))
        .data;
    } catch (error) {
      throw toTicketError(error, "No se pudo crear el ticket.");
    }
  },

  async get(headers: Record<string, string>, id: number): Promise<Ticket> {
    try {
      return (await httpClient.get<Ticket>(`/tickets/${id}`, { headers })).data;
    } catch (error) {
      const apiError = toApiError(error, "No se pudo cargar el ticket.");
      if (apiError.isNotFound) {
        throw new ApiError("Ticket no encontrado", {
          status: apiError.status,
          cause: apiError,
        });
      }
      throw apiError;
    }
  },

  async history(
    headers: Record<string, string>,
    id: number,
  ): Promise<TicketHistoryEntry[]> {
    try {
      return (
        await httpClient.get<TicketHistoryEntry[]>(`/tickets/${id}/history`, {
          headers,
        })
      ).data;
    } catch (error) {
      throw toApiError(error, "No se pudo cargar el historial de cambios.");
    }
  },

  async views(
    headers: Record<string, string>,
    id: number,
  ): Promise<TicketView[]> {
    try {
      return (
        await httpClient.get<TicketView[]>(`/tickets/${id}/views`, { headers })
      ).data;
    } catch (error) {
      throw toApiError(error, "No se pudo cargar el historial de vistas.");
    }
  },

  async changeStatus(
    headers: Record<string, string>,
    id: number,
    status: TicketStatus,
  ): Promise<Ticket> {
    try {
      return (
        await httpClient.post<Ticket>(
          `/tickets/${id}/status`,
          { status },
          { headers },
        )
      ).data;
    } catch (error) {
      throw toTicketError(error, "No se pudo cambiar el estado del ticket.");
    }
  },

  async escalate(
    headers: Record<string, string>,
    id: number,
    input: EscalateTicketInput,
  ): Promise<Ticket> {
    try {
      return (
        await httpClient.post<Ticket>(`/tickets/${id}/escalate`, input, {
          headers,
        })
      ).data;
    } catch (error) {
      const apiError = toTicketError(error, "No se pudo escalar el ticket.");
      if (
        apiError.isNotFound &&
        apiError.message.startsWith("Rol desconocido")
      ) {
        throw new ApiError(ROLE_NOT_FOUND_MESSAGE, {
          status: apiError.status,
          cause: apiError,
        });
      }
      throw apiError;
    }
  },

  async remove(headers: Record<string, string>, id: number): Promise<void> {
    try {
      await httpClient.delete(`/tickets/${id}`, { headers });
    } catch (error) {
      throw toTicketError(error, "No se pudo eliminar el ticket.");
    }
  },
};

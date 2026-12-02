import { httpClient } from "../../../shared/services/httpClient.ts";
import { sessionHeaders } from "../../authentication/services/sessionHeaders.ts";
import { toApiError } from "../../../shared/services/ApiError.ts";
import type { LabUser } from "../../authentication/types/auth.ts";
import type { UserWithRoles } from "../types/userRoles.ts";

export const userRolesService = {
  async getUsers(): Promise<LabUser[]> {
    try {
      const { data } = await httpClient.get<LabUser[]>("/users", {
        headers: sessionHeaders(),
      });
      return data;
    } catch (error) {
      throw toApiError(error, "No se pudieron cargar los usuarios.");
    }
  },
  async getUser(id: string): Promise<UserWithRoles> {
    try {
      const { data } = await httpClient.get<UserWithRoles>(
        `/users/${encodeURIComponent(id)}`,
        {
          headers: sessionHeaders(),
        },
      );
      return data;
    } catch (error) {
      throw toApiError(error, "No se pudo cargar el usuario.");
    }
  },
  async assign(id: string, role: string): Promise<void> {
    try {
      await httpClient.post(
        `/users/${encodeURIComponent(id)}/roles`,
        { role },
        {
          headers: sessionHeaders(),
        },
      );
    } catch (error) {
      throw toApiError(error, "No se pudo asignar el rol.");
    }
  },
  async revoke(id: string, role: string): Promise<void> {
    try {
      await httpClient.delete(
        `/users/${encodeURIComponent(id)}/roles/${encodeURIComponent(role)}`,
        {
          headers: sessionHeaders(),
        },
      );
    } catch (error) {
      throw toApiError(error, "No se pudo revocar el rol.");
    }
  },
};

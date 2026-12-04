import { useSessionStore } from "./useSessionStore.ts";

/**
 * ¿La sesión actual tiene este permiso (READ, WRITE, DELETE, ADMIN)?
 * Solo UI: oculta o deshabilita controles. La autorización real la decide
 * el backend en cada solicitud y responde 403 si no corresponde.
 */
export function useHasPermission(permission: string): boolean {
  return useSessionStore((state) => state.permissions.includes(permission));
}

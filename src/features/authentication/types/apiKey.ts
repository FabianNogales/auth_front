export interface ApiKey {
  id: number
  user_id: number
  label: string | null
  created_at: string | null
  expires_at: string | null
  revoked_at: string | null
  /** Permisos a los que se restringe la clave; null/ausente = todo lo que pueda su dueño. */
  scopes?: string[] | null
}

export interface IssueApiKeyInput {
  user_id: number
  label: string
  expires_at: string | null
  /** Omitir = permisos completos (los de su dueño). */
  scopes?: string[]
}

/** Permisos base del laboratorio que se pueden asignar a una clave. */
export const API_KEY_PERMISSIONS = [
  { name: 'READ', label: 'Leer', description: 'Ver tickets' },
  { name: 'WRITE', label: 'Escribir', description: 'Crear y modificar tickets' },
  { name: 'DELETE', label: 'Eliminar', description: 'Eliminar tickets' },
  { name: 'ADMIN', label: 'Administrar', description: 'Usuarios, roles, claves y experimentos' },
] as const

/** Respuesta de POST /auth/api-key/login: quién es la clave y qué puede hacer. */
export interface ApiKeyCheck {
  user: { id: string; name: string; email: string }
  mechanism: string
  key_id: number | null
  label: string | null
  expires_at: string | null
  roles: { name: string }[]
  /** Alcances de la clave (null = sin restricción). */
  scopes: string[] | null
  /** Permisos del rol de su dueño. */
  role_permissions: string[]
  /** Permisos efectivos: los del rol recortados por los alcances. */
  permissions: string[]
}

export interface ProbeResult {
  status: number
  layer: string | null
  detail: string | null
}

/** ¿Los alcances elegidos son enviables? (personalizados exigen al menos uno). */
export function isValidScopes(value: string[] | null): boolean {
  return value === null || value.length > 0
}

export function describeScopes(scopes: string[] | null | undefined): string {
  return scopes == null ? 'Completos (los de su dueño)' : scopes.join(', ')
}

export interface IssuedApiKey {
  key: ApiKey
  plain: string
}

export function apiKeyStatus(key: ApiKey): 'Activa' | 'Revocada' | 'Expirada' {
  if (key.revoked_at !== null) return 'Revocada'
  if (key.expires_at !== null && Date.parse(key.expires_at) <= Date.now())
    return 'Expirada'
  return 'Activa'
}

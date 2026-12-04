import { isAxiosError } from 'axios'
import { httpClient } from '../../../shared/services/httpClient.ts'
import { ApiError, toApiError } from '../../../shared/services/ApiError.ts'
import type { LabUser } from '../types/auth.ts'
import type {
  ApiKey,
  ApiKeyCheck,
  IssuedApiKey,
  IssueApiKeyInput,
  ProbeResult,
} from '../types/apiKey.ts'

export const apiKeyService = {
  async users(headers: Record<string, string>): Promise<LabUser[]> {
    try {
      return (await httpClient.get<LabUser[]>('/users', { headers })).data
    } catch (error) {
      throw toApiError(error, 'No se pudieron cargar los usuarios.')
    }
  },
  async list(
    userId: number,
    headers: Record<string, string>,
  ): Promise<ApiKey[]> {
    try {
      return (
        await httpClient.get<ApiKey[]>(`/auth/api-key/users/${userId}/keys`, {
          headers,
        })
      ).data
    } catch (error) {
      throw toApiError(error, 'No se pudieron cargar las API Keys.')
    }
  },
  async issue(
    input: IssueApiKeyInput,
    headers: Record<string, string>,
  ): Promise<IssuedApiKey> {
    try {
      return (
        await httpClient.post<IssuedApiKey>('/auth/api-key/issue', input, {
          headers,
        })
      ).data
    } catch (error) {
      const apiError = toApiError(error, 'No se pudo emitir la API Key.')
      if (
        apiError.isValidation &&
        apiError.errors &&
        typeof apiError.errors === 'object'
      ) {
        const message = Object.values(apiError.errors)
          .flat()
          .find((value) => typeof value === 'string')
        if (typeof message === 'string')
          throw new ApiError(message, { status: 422, errors: apiError.errors })
      }
      throw apiError
    }
  },
  async revoke(id: number, headers: Record<string, string>): Promise<void> {
    try {
      await httpClient.post(`/auth/api-key/revoke/${id}`, undefined, {
        headers,
      })
    } catch (error) {
      throw toApiError(error, 'No se pudo revocar la API Key.')
    }
  },

  async updateScopes(
    id: number,
    scopes: string[] | null,
    headers: Record<string, string>,
  ): Promise<ApiKey> {
    try {
      return (
        await httpClient.put<ApiKey>(
          `/auth/api-key/${id}/scopes`,
          { scopes },
          { headers },
        )
      ).data
    } catch (error) {
      throw toApiError(error, 'No se pudieron cambiar los permisos de la API Key.')
    }
  },

  /** Verifica una clave y devuelve su dueño, roles, alcances y permisos efectivos. */
  async verify(apiKey: string): Promise<ApiKeyCheck> {
    try {
      return (
        await httpClient.post<ApiKeyCheck>('/auth/api-key/login', {
          key: apiKey.trim(),
        })
      ).data
    } catch (error) {
      throw toApiError(error, 'No autenticado')
    }
  },

  /**
   * Prueba segura de la clave sobre tickets: leer (READ) o crear un ticket de
   * prueba (WRITE). Nunca elimina. Un 403 no es un fallo: es el resultado.
   */
  async probe(apiKey: string, action: 'read' | 'write'): Promise<ProbeResult> {
    const headers = { 'X-API-Key': apiKey.trim() }
    try {
      const response =
        action === 'read'
          ? await httpClient.get('/tickets', { headers })
          : await httpClient.post(
              '/tickets',
              { title: 'Ticket de prueba (API Key)' },
              { headers },
            )
      return { status: response.status, layer: null, detail: null }
    } catch (error) {
      if (isAxiosError(error) && error.response !== undefined) {
        const data = error.response.data as
          | { layer?: unknown; detail?: unknown }
          | undefined
        return {
          status: error.response.status,
          layer: typeof data?.layer === 'string' ? data.layer : null,
          detail: typeof data?.detail === 'string' ? data.detail : null,
        }
      }
      throw toApiError(error, 'No se pudo enviar la solicitud.')
    }
  },

  async getProtectedResource<T>(path: string, apiKey: string): Promise<T> {
    try {
      const response = await httpClient.get<T>(path, {
        headers: {
          'X-API-Key': apiKey.trim(),
        },
      })
      return response.data
    } catch (error) {
      throw toApiError(error, 'No autenticado')
    }
  },

  async testProtected(apiKey: string): Promise<unknown> {
    return apiKeyService.getProtectedResource('/auth/api-key/protected-resource', apiKey)
  },
}

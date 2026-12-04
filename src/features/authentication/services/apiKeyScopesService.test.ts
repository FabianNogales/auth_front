import { AxiosError } from 'axios'
import { beforeEach, expect, it, vi } from 'vitest'
import { httpClient } from '../../../shared/services/httpClient.ts'
import { apiKeyService } from './apiKeyService.ts'

vi.mock('../../../shared/services/httpClient.ts', () => ({
  httpClient: { get: vi.fn(), post: vi.fn(), put: vi.fn() },
}))

function axiosError(status: number, data: unknown) {
  return new AxiosError('fallo', String(status), undefined, undefined, {
    status,
    data,
    statusText: '',
    headers: {},
    config: {} as never,
  })
}

beforeEach(() => vi.clearAllMocks())

it('cambia los permisos con PUT /auth/api-key/{id}/scopes', async () => {
  vi.mocked(httpClient.put).mockResolvedValueOnce({ data: { id: 3, scopes: ['READ'] } })
  await apiKeyService.updateScopes(3, ['READ'], { Authorization: 'x' })
  expect(httpClient.put).toHaveBeenCalledWith('/auth/api-key/3/scopes', { scopes: ['READ'] }, { headers: { Authorization: 'x' } })
  vi.mocked(httpClient.put).mockResolvedValueOnce({ data: { id: 3, scopes: null } })
  await apiKeyService.updateScopes(3, null, {})
  expect(httpClient.put).toHaveBeenLastCalledWith('/auth/api-key/3/scopes', { scopes: null }, { headers: {} })
})

it('verifica la clave recortada con POST /auth/api-key/login', async () => {
  vi.mocked(httpClient.post).mockResolvedValueOnce({ data: { permissions: ['READ'] } })
  expect(await apiKeyService.verify('  clave  ')).toEqual({ permissions: ['READ'] })
  expect(httpClient.post).toHaveBeenCalledWith('/auth/api-key/login', { key: 'clave' })
})

it('probar leer usa GET /tickets y escribir usa POST /tickets con la clave', async () => {
  vi.mocked(httpClient.get).mockResolvedValueOnce({ status: 200, data: [] })
  expect(await apiKeyService.probe(' clave ', 'read')).toEqual({ status: 200, layer: null, detail: null })
  expect(httpClient.get).toHaveBeenCalledWith('/tickets', { headers: { 'X-API-Key': 'clave' } })

  vi.mocked(httpClient.post).mockResolvedValueOnce({ status: 201, data: {} })
  expect((await apiKeyService.probe('clave', 'write')).status).toBe(201)
  expect(httpClient.post).toHaveBeenCalledWith('/tickets', { title: 'Ticket de prueba (API Key)' }, { headers: { 'X-API-Key': 'clave' } })
})

it('un 403 no es una excepción: devuelve el código, la capa y el detalle', async () => {
  vi.mocked(httpClient.post).mockRejectedValueOnce(
    axiosError(403, { error: 'forbidden', layer: 'rbac', detail: 'La API Key no incluye el permiso WRITE.' }),
  )
  expect(await apiKeyService.probe('clave', 'write')).toEqual({
    status: 403,
    layer: 'rbac',
    detail: 'La API Key no incluye el permiso WRITE.',
  })
})

it('sin respuesta del servidor sí lanza error', async () => {
  vi.mocked(httpClient.get).mockRejectedValueOnce(new AxiosError('Network Error', 'ERR_NETWORK'))
  await expect(apiKeyService.probe('clave', 'read')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
})

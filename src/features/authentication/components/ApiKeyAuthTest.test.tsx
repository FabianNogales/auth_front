import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../../../shared/services/ApiError.ts'
import { apiKeyService } from '../services/apiKeyService.ts'
import type { ApiKeyCheck } from '../types/apiKey.ts'
import { ApiKeyAuthTest } from './ApiKeyAuthTest.tsx'

vi.mock('../services/apiKeyService', () => ({
  apiKeyService: { verify: vi.fn(), probe: vi.fn() },
}))

const editorKey: ApiKeyCheck = {
  user: { id: '5', name: 'Editor Demo', email: 'editor@lab.test' },
  mechanism: 'api_key',
  key_id: 12,
  label: 'Clave de lectura',
  expires_at: null,
  roles: [{ name: 'EDITOR' }],
  scopes: ['READ', 'DELETE'],
  role_permissions: ['READ', 'WRITE'],
  permissions: ['READ'],
}

function verify(key = 'clave-de-prueba-123456') {
  fireEvent.change(screen.getByLabelText('API Key'), { target: { value: key } })
  fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
}

function row(permission: string): HTMLElement {
  return screen.getByText(new RegExp(`^${permission}`), { selector: 'td' }).closest('tr') as HTMLElement
}

describe('prueba de autenticación con API Key', () => {
  beforeEach(() => vi.clearAllMocks())

  it('muestra quién es el dueño, la clave y lo que puede y no puede hacer', async () => {
    vi.mocked(apiKeyService.verify).mockResolvedValue(editorKey)
    render(<ApiKeyAuthTest />)
    verify()

    expect(await screen.findByText('¡Autenticación exitosa!')).toBeInTheDocument()
    expect(screen.getByText('Editor Demo (editor@lab.test)')).toBeInTheDocument()
    expect(screen.getByText('EDITOR')).toBeInTheDocument()
    expect(screen.getByText('READ, DELETE')).toBeInTheDocument()
    expect(apiKeyService.verify).toHaveBeenCalledWith('clave-de-prueba-123456')

    expect(within(row('READ')).getByText('Permitido')).toBeInTheDocument()
    expect(within(row('WRITE')).getByText(/La clave no lo incluye/)).toBeInTheDocument()
    // DELETE está en la clave, pero el rol del dueño no lo tiene: la clave no supera a su dueño.
    expect(within(row('DELETE')).getByText(/El rol de su dueño no lo tiene/)).toBeInTheDocument()
    expect(within(row('ADMIN')).getByText(/Bloqueado/)).toBeInTheDocument()
  })

  it('una clave inválida muestra No autenticado y ningún panel', async () => {
    vi.mocked(apiKeyService.verify).mockRejectedValue(new ApiError('No autenticado', { status: 401 }))
    render(<ApiKeyAuthTest />)
    verify('clave-incorrecta-123')
    expect(await screen.findByRole('alert')).toHaveTextContent('No autenticado')
    expect(screen.queryByText('¡Autenticación exitosa!')).toBeNull()
  })

  it('sin escribir nada no llama a la API', () => {
    render(<ApiKeyAuthTest />)
    fireEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))
    expect(screen.getByRole('alert')).toHaveTextContent('No autenticado')
    expect(apiKeyService.verify).not.toHaveBeenCalled()
  })

  it('las pruebas muestran el código HTTP: leer funciona y escribir da 403 en la capa rbac', async () => {
    vi.mocked(apiKeyService.verify).mockResolvedValue(editorKey)
    vi.mocked(apiKeyService.probe)
      .mockResolvedValueOnce({ status: 200, layer: null, detail: null })
      .mockResolvedValueOnce({ status: 403, layer: 'rbac', detail: 'La API Key no incluye el permiso WRITE.' })
    render(<ApiKeyAuthTest />)
    verify()
    await screen.findByText('¡Autenticación exitosa!')

    fireEvent.click(screen.getByRole('button', { name: 'Listar tickets (READ)' }))
    expect(await screen.findByText('GET /tickets (READ) → 200')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Crear ticket de prueba (WRITE)' }))
    expect(
      await screen.findByText(/POST \/tickets \(WRITE\) → 403 · capa rbac · La API Key no incluye el permiso WRITE\./),
    ).toBeInTheDocument()
    expect(apiKeyService.probe).toHaveBeenNthCalledWith(1, 'clave-de-prueba-123456', 'read')
    expect(apiKeyService.probe).toHaveBeenNthCalledWith(2, 'clave-de-prueba-123456', 'write')
  })

  it('no ofrece ninguna prueba de eliminación', async () => {
    vi.mocked(apiKeyService.verify).mockResolvedValue(editorKey)
    render(<ApiKeyAuthTest />)
    verify()
    await screen.findByText('¡Autenticación exitosa!')
    expect(screen.queryByRole('button', { name: /eliminar/i })).toBeNull()
  })

  it('«Verificar de nuevo» refleja los permisos recién cambiados', async () => {
    vi.mocked(apiKeyService.verify)
      .mockResolvedValueOnce(editorKey)
      .mockResolvedValueOnce({ ...editorKey, scopes: null, permissions: ['READ', 'WRITE'] })
    render(<ApiKeyAuthTest />)
    verify()
    await screen.findByText('¡Autenticación exitosa!')
    expect(within(row('WRITE')).getByText(/Bloqueado/)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Verificar de nuevo' }))
    await waitFor(() => expect(within(row('WRITE')).getByText('Permitido')).toBeInTheDocument())
    expect(screen.getByText('Completos (los de su dueño)')).toBeInTheDocument()
  })
})

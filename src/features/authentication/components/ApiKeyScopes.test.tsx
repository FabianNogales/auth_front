import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { IssueApiKeyForm } from './IssueApiKeyForm.tsx'
import { ApiKeyTable } from './ApiKeyTable.tsx'
import type { ApiKey } from '../types/apiKey.ts'

vi.mock('sonner', () => ({ toast: { info: vi.fn(), success: vi.fn(), error: vi.fn() } }))

const key: ApiKey = {
  id: 1,
  user_id: 2,
  label: 'Prueba',
  created_at: '2026-01-01T12:00:00Z',
  expires_at: null,
  revoked_at: null,
  scopes: null,
}

describe('permisos al emitir una API Key', () => {
  beforeEach(() => vi.clearAllMocks())

  it('por defecto son completos y no se envían alcances', async () => {
    const issue = vi.fn().mockResolvedValue(undefined)
    render(<IssueApiKeyForm onIssue={issue} disabled={false} />)
    expect((screen.getByLabelText('Permisos completos') as HTMLInputElement).checked).toBe(true)
    fireEvent.change(screen.getByLabelText('Etiqueta'), { target: { value: 'Completa' } })
    fireEvent.click(screen.getByRole('button', { name: 'Emitir API Key' }))
    await waitFor(() => expect(issue).toHaveBeenCalledWith('Completa', null))
  })

  it('con permisos personalizados envía solo los elegidos', async () => {
    const issue = vi.fn().mockResolvedValue(undefined)
    render(<IssueApiKeyForm onIssue={issue} disabled={false} />)
    fireEvent.change(screen.getByLabelText('Etiqueta'), { target: { value: 'Solo lectura y escritura' } })
    fireEvent.click(screen.getByLabelText('Personalizados'))
    fireEvent.click(screen.getByLabelText(/^WRITE/))
    fireEvent.click(screen.getByRole('button', { name: 'Emitir API Key' }))
    await waitFor(() =>
      expect(issue).toHaveBeenCalledWith('Solo lectura y escritura', null, ['READ', 'WRITE']),
    )
  })

  it('no deja emitir una clave personalizada sin ningún permiso', async () => {
    const issue = vi.fn()
    render(<IssueApiKeyForm onIssue={issue} disabled={false} />)
    fireEvent.change(screen.getByLabelText('Etiqueta'), { target: { value: 'Vacía' } })
    fireEvent.click(screen.getByLabelText('Personalizados'))
    fireEvent.click(screen.getByLabelText(/^READ/))
    expect(screen.getByText('Selecciona al menos un permiso')).toBeInTheDocument()
    expect((screen.getByRole('button', { name: 'Emitir API Key' }) as HTMLButtonElement).disabled).toBe(true)
    expect(issue).not.toHaveBeenCalled()
  })
})

describe('permisos de las API Keys ya emitidas', () => {
  it('muestra los permisos de cada clave', () => {
    render(
      <ApiKeyTable
        keys={[key, { ...key, id: 2, label: 'Lectura', scopes: ['READ'] }]}
        onRevoke={vi.fn()}
        pending={false}
      />,
    )
    expect(screen.getByText('Completos (los de su dueño)')).toBeInTheDocument()
    expect(screen.getByText('READ')).toBeInTheDocument()
  })

  it('cambia los permisos sin reemitir la clave', async () => {
    const change = vi.fn().mockResolvedValue(undefined)
    render(
      <ApiKeyTable
        keys={[{ ...key, scopes: ['READ'] }]}
        onRevoke={vi.fn()}
        onChangeScopes={change}
        pending={false}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar permisos de Prueba' }))
    fireEvent.click(screen.getByLabelText(/^WRITE/))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar permisos' }))
    await waitFor(() => expect(change).toHaveBeenCalledWith(1, ['READ', 'WRITE']))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Guardar permisos' })).toBeNull())
  })

  it('permite volver a permisos completos', async () => {
    const change = vi.fn().mockResolvedValue(undefined)
    render(
      <ApiKeyTable
        keys={[{ ...key, scopes: ['READ'] }]}
        onRevoke={vi.fn()}
        onChangeScopes={change}
        pending={false}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar permisos de Prueba' }))
    fireEvent.click(screen.getByLabelText('Permisos completos'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar permisos' }))
    await waitFor(() => expect(change).toHaveBeenCalledWith(1, null))
  })

  it('si el servidor rechaza el cambio, la edición queda abierta', async () => {
    const change = vi.fn().mockRejectedValue(new Error('403'))
    render(<ApiKeyTable keys={[key]} onRevoke={vi.fn()} onChangeScopes={change} pending={false} />)
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar permisos de Prueba' }))
    fireEvent.click(screen.getByLabelText('Personalizados'))
    fireEvent.click(screen.getByRole('button', { name: 'Guardar permisos' }))
    await waitFor(() => expect(change).toHaveBeenCalled())
    expect(await screen.findByRole('button', { name: 'Guardar permisos' })).toBeInTheDocument()
  })

  it('una clave revocada no se puede editar y sin onChangeScopes no hay edición', () => {
    const view = render(
      <ApiKeyTable
        keys={[{ ...key, revoked_at: '2026-01-02T00:00:00Z' }]}
        onRevoke={vi.fn()}
        onChangeScopes={vi.fn()}
        pending={false}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Cambiar permisos de Prueba' })).toBeNull()
    view.rerender(<ApiKeyTable keys={[key]} onRevoke={vi.fn()} pending={false} />)
    expect(screen.queryByRole('button', { name: 'Cambiar permisos de Prueba' })).toBeNull()
  })
})

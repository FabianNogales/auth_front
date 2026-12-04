import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ProtectedRoute } from '../authentication/components/ProtectedRoute.tsx'
import { useSessionStore } from '../authentication/hooks/useSessionStore.ts'
import { rolesService } from '../roles/services/rolesService.ts'
import { userRolesService } from '../users/services/userRolesService.ts'
import { TicketDetailPage } from './pages/TicketDetailPage.tsx'
import { TicketsPage } from './pages/TicketsPage.tsx'
import { ApiError } from '../../shared/services/ApiError.ts'
import { FORBIDDEN_MESSAGE, ticketsService } from './services/ticketsService.ts'
import type { Ticket } from './types/ticket.ts'

vi.mock('./services/ticketsService.ts', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./services/ticketsService.ts')>()),
  ticketsService: {
    list: vi.fn(),
    get: vi.fn(),
    history: vi.fn(),
    views: vi.fn(),
    create: vi.fn(),
    changeStatus: vi.fn(),
    escalate: vi.fn(),
    remove: vi.fn(),
  },
}))
vi.mock('../roles/services/rolesService.ts', () => ({
  rolesService: { getRoles: vi.fn() },
}))
vi.mock('../users/services/userRolesService.ts', () => ({
  userRolesService: { getUsers: vi.fn() },
}))
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const sessionUser = { id: '1', name: 'Ana', email: 'ana@lab.test', is_active: true }

// Permisos que el seeder da a cada rol base.
const PERMISSIONS = {
  viewer: ['READ'],
  editor: ['READ', 'WRITE'],
  admin: ['READ', 'WRITE', 'DELETE', 'ADMIN'],
} as const
type Persona = keyof typeof PERMISSIONS

const ticket: Ticket = {
  id: 7,
  title: 'Caída de red',
  description: null,
  status: 'OPEN',
  priority: 'HIGH',
  created_by: 1,
  assigned_to: null,
  assigned_role: null,
  escalated_at: null,
  resolved_at: null,
  closed_at: null,
  deleted_at: null,
}

function loginAs(persona: Persona) {
  useSessionStore.getState().loginBasic(`${persona}@lab.test`, 'password', sessionUser)
  useSessionStore.getState().setPermissions([...PERMISSIONS[persona]])
}

function renderAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>Inicio</p>} />
          <Route path="/tickets" element={<ProtectedRoute permissions={['READ']}><TicketsPage /></ProtectedRoute>} />
          <Route path="/tickets/nuevo" element={<ProtectedRoute permissions={['WRITE']}><p>Formulario de ticket</p></ProtectedRoute>} />
          <Route path="/tickets/:ticketId" element={<ProtectedRoute permissions={['READ']}><TicketDetailPage /></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(ticketsService.list).mockResolvedValue([ticket])
  vi.mocked(ticketsService.get).mockResolvedValue(ticket)
  vi.mocked(ticketsService.history).mockResolvedValue([])
  vi.mocked(ticketsService.views).mockResolvedValue([])
  vi.mocked(ticketsService.remove).mockResolvedValue(undefined)
  vi.mocked(rolesService.getRoles).mockResolvedValue([])
  vi.mocked(userRolesService.getUsers).mockResolvedValue([])
})

afterEach(() => {
  useSessionStore.getState().logout()
})

describe('lista de tickets', () => {
  it('viewer solo consulta: no ve "Crear ticket"', async () => {
    loginAs('viewer')
    renderAt('/tickets')
    expect(await screen.findByText('Caída de red')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Crear ticket' })).toBeNull()
  })

  it.each(['editor', 'admin'] as const)('%s ve "Crear ticket"', async (persona) => {
    loginAs(persona)
    renderAt('/tickets')
    expect(await screen.findByRole('button', { name: 'Crear ticket' })).toBeTruthy()
  })
})

describe('detalle de ticket', () => {
  it('viewer solo lee: sin cambiar estado, escalar ni eliminar', async () => {
    loginAs('viewer')
    renderAt('/tickets/7')
    expect(await screen.findByText('Tu rol solo permite consultar este ticket.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Eliminar ticket' })).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Escalar ticket' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Escalar ticket' })).toBeNull()
    expect(screen.queryByRole('button', { name: /cambiar estado|actualizar estado/i })).toBeNull()
  })

  it('editor puede modificar pero no eliminar', async () => {
    loginAs('editor')
    renderAt('/tickets/7')
    expect(await screen.findByRole('heading', { name: 'Escalar ticket' })).toBeTruthy()
    expect(screen.queryByText('Tu rol solo permite consultar este ticket.')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Eliminar ticket' })).toBeNull()
  })

  it('admin ve eliminar y, tras confirmar, elimina el ticket y vuelve a la lista', async () => {
    loginAs('admin')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderAt('/tickets/7')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar ticket' }))
    await waitFor(() => expect(ticketsService.remove).toHaveBeenCalledWith(expect.anything(), 7))
    expect(await screen.findByRole('heading', { name: 'Tickets' })).toBeTruthy()
  })

  it('si el admin cancela la confirmación no se elimina nada', async () => {
    loginAs('admin')
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderAt('/tickets/7')
    fireEvent.click(await screen.findByRole('button', { name: 'Eliminar ticket' }))
    expect(ticketsService.remove).not.toHaveBeenCalled()
  })

  it('un ticket CLOSED no se puede eliminar (regla del backend)', async () => {
    loginAs('admin')
    vi.mocked(ticketsService.get).mockResolvedValue({ ...ticket, status: 'CLOSED' })
    renderAt('/tickets/7')
    const button = await screen.findByRole('button', { name: 'Eliminar ticket' })
    expect((button as HTMLButtonElement).disabled).toBe(true)
  })
})

describe('rutas protegidas por permiso', () => {
  it('viewer que entra a /tickets/nuevo vuelve al inicio', async () => {
    loginAs('viewer')
    renderAt('/tickets/nuevo')
    expect(await screen.findByText('Inicio')).toBeTruthy()
    expect(screen.queryByText('Formulario de ticket')).toBeNull()
  })

  it('editor entra a /tickets/nuevo', async () => {
    loginAs('editor')
    renderAt('/tickets/nuevo')
    expect(await screen.findByText('Formulario de ticket')).toBeTruthy()
  })

  it('un rol sin READ no entra a /tickets', async () => {
    useSessionStore.getState().loginBasic('x@lab.test', 'password', sessionUser)
    useSessionStore.getState().setPermissions([])
    renderAt('/tickets')
    expect(await screen.findByText('Inicio')).toBeTruthy()
  })
})

describe('respuesta 403 del backend', () => {
  it('eliminar sin permiso muestra un mensaje claro', async () => {
    const { ticketsService: real } = await vi.importActual<typeof import('./services/ticketsService.ts')>('./services/ticketsService.ts')
    const { httpClient } = await import('../../shared/services/httpClient.ts')
    const { AxiosError } = await import('axios')
    vi.spyOn(httpClient, 'delete').mockRejectedValue(
      new AxiosError('forbidden', '403', undefined, undefined, {
        status: 403, data: { layer: 'rbac' }, statusText: 'Forbidden', headers: {}, config: {} as never,
      }),
    )
    await expect(real.remove({}, 7)).rejects.toMatchObject({
      status: 403,
      message: FORBIDDEN_MESSAGE,
    })
    expect(ApiError).toBeDefined()
  })
})

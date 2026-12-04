import { useState } from 'react'

import { apiKeyService } from '../services/apiKeyService.ts'
import {
  API_KEY_PERMISSIONS,
  describeScopes,
  type ApiKeyCheck,
  type ProbeResult,
} from '../types/apiKey.ts'
import styles from './ApiKeyVerification.module.css'

type Action = 'read' | 'write'

const ACTION_LABELS: Record<Action, string> = {
  read: 'GET /tickets (READ)',
  write: 'POST /tickets (WRITE)',
}

function expiry(value: string | null): string {
  return value === null ? 'Sin expiración' : new Date(value).toLocaleString()
}

function reasonFor(check: ApiKeyCheck, permission: string): string | null {
  if (!check.role_permissions.includes(permission)) {
    return 'El rol de su dueño no lo tiene'
  }
  if (check.scopes !== null && !check.scopes.includes(permission)) {
    return 'La clave no lo incluye'
  }
  return null
}

type VerificationProps = {
  check: ApiKeyCheck
  /** Clave en texto plano con la que se verificó (para las pruebas). */
  apiKey: string
  onRecheck: () => void
  rechecking: boolean
}

/**
 * Resultado de verificar una API Key: quién es, qué puede hacer y botones de
 * prueba seguros (leer y crear un ticket de prueba; nunca elimina).
 */
export function ApiKeyVerification({ check, apiKey, onRecheck, rechecking }: VerificationProps) {
  const [results, setResults] = useState<Partial<Record<Action, ProbeResult | 'error'>>>({})
  const [running, setRunning] = useState<Action | null>(null)

  const run = async (action: Action) => {
    setRunning(action)
    try {
      const result = await apiKeyService.probe(apiKey, action)
      setResults((current) => ({ ...current, [action]: result }))
    } catch {
      setResults((current) => ({ ...current, [action]: 'error' }))
    } finally {
      setRunning(null)
    }
  }

  return (
    <section aria-label="Resultado de la verificación">
      <h3>¡Autenticación exitosa!</h3>
      <dl className={styles.summary}>
        <dt>Dueño</dt>
        <dd>
          {check.user.name} ({check.user.email})
        </dd>
        <dt>Rol</dt>
        <dd>{check.roles.map((role) => role.name).join(', ') || 'Sin rol'}</dd>
        <dt>Clave</dt>
        <dd>
          {check.label ?? 'Sin etiqueta'}
          {check.key_id !== null && <small> #{check.key_id}</small>}
        </dd>
        <dt>Vence</dt>
        <dd>{expiry(check.expires_at)}</dd>
        <dt>Permisos de la clave</dt>
        <dd>{describeScopes(check.scopes)}</dd>
      </dl>

      <div className={styles.tableWrap}>
        <table className={styles.matrix}>
          <caption>Qué puede hacer esta clave</caption>
          <thead>
            <tr>
              <th>Permiso</th>
              <th>Rol del dueño</th>
              <th>Incluido en la clave</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {API_KEY_PERMISSIONS.map((permission) => {
              const owner = check.role_permissions.includes(permission.name)
              const scoped = check.scopes === null || check.scopes.includes(permission.name)
              const allowed = check.permissions.includes(permission.name)
              const reason = reasonFor(check, permission.name)
              return (
                <tr key={permission.name}>
                  <td>
                    {permission.name} <small>{permission.description}</small>
                  </td>
                  <td>{owner ? '✓' : '✗'}</td>
                  <td>{scoped ? '✓' : '✗'}</td>
                  <td className={allowed ? styles.allowed : styles.blocked}>
                    {allowed ? 'Permitido' : `Bloqueado${reason ? ` — ${reason}` : ''}`}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <div className={styles.actions}>
        <button type="button" disabled={running !== null} onClick={() => void run('read')}>
          Listar tickets (READ)
        </button>
        <button type="button" disabled={running !== null} onClick={() => void run('write')}>
          Crear ticket de prueba (WRITE)
        </button>
        <button type="button" disabled={rechecking} onClick={onRecheck}>
          {rechecking ? 'Verificando…' : 'Verificar de nuevo'}
        </button>
      </div>

      {(Object.keys(results) as Action[]).map((action) => {
        const result = results[action]
        if (result === undefined) return null
        if (result === 'error') {
          return (
            <p key={action} role="status" className={`${styles.result} ${styles.resultDenied}`}>
              {ACTION_LABELS[action]} → no se pudo enviar la solicitud
            </p>
          )
        }
        const ok = result.status >= 200 && result.status < 300
        return (
          <p
            key={action}
            role="status"
            className={`${styles.result} ${ok ? styles.resultOk : styles.resultDenied}`}
          >
            {ACTION_LABELS[action]} → {result.status}
            {result.layer ? ` · capa ${result.layer}` : ''}
            {result.detail ? ` · ${result.detail}` : ''}
          </p>
        )
      })}
      <p className={styles.note}>
        Crear ticket de prueba añade un ticket real. Eliminar no se prueba aquí
        para no borrar datos: el cuadro de arriba indica si la clave lo permitiría.
        Si cambias los permisos de la clave, pulsa «Verificar de nuevo».
      </p>
    </section>
  )
}

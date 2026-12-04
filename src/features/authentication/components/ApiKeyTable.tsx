import { Fragment, useState } from 'react'
import { toast } from 'sonner'
import {
  apiKeyStatus,
  describeScopes,
  isValidScopes,
  type ApiKey,
} from '../types/apiKey.ts'
import styles from '../pages/ApiKeysPage.module.css'
import { ScopePicker } from './ScopePicker.tsx'

function date(value: string | null) {
  return value === null ? '—' : new Date(value).toLocaleString()
}
export function ApiKeyTable({
  keys,
  onRevoke,
  onChangeScopes,
  pending,
}: {
  keys: ApiKey[]
  onRevoke: (id: number) => void
  /** Si se omite, la tabla no permite editar permisos. Debe rechazar si falla. */
  onChangeScopes?: (id: number, scopes: string[] | null) => Promise<unknown>
  pending: boolean
}) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState<string[] | null>(null)
  const [saving, setSaving] = useState(false)

  const save = async (id: number) => {
    if (!onChangeScopes || !isValidScopes(draft)) return
    setSaving(true)
    try {
      await onChangeScopes(id, draft)
      setEditingId(null)
    } catch {
      /* El hook ya mostró el error; la edición queda abierta para reintentar. */
    } finally {
      setSaving(false)
    }
  }

  if (!keys.length)
    return (
      <p className={styles.empty}>
        Este usuario no tiene API Keys registradas.
      </p>
    )
  return (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        <caption>API Keys del usuario seleccionado</caption>
        <thead>
          <tr>
            <th>Etiqueta</th>
            <th>Creación</th>
            <th>Expiración</th>
            <th>Permisos</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((key) => {
            const status = apiKeyStatus(key)
            return (
              <Fragment key={key.id}>
              <tr>
                <td data-label="Etiqueta">
                  {key.label ?? 'Sin etiqueta'}
                  <small>#{key.id}</small>
                </td>
                <td data-label="Creación">{date(key.created_at)}</td>
                <td data-label="Expiración">
                  {key.expires_at ? date(key.expires_at) : 'Sin expiración'}
                </td>
                <td data-label="Permisos">{describeScopes(key.scopes)}</td>
                <td data-label="Estado">
                  <span className={styles.badge} data-status={status}>
                    {status}
                  </span>
                </td>
                <td data-label="Acciones">
                  {onChangeScopes && key.revoked_at === null && (
                    <button
                      type="button"
                      disabled={pending || saving}
                      aria-label={`Cambiar permisos de ${key.label ?? `API Key ${key.id}`}`}
                      onClick={() => {
                        setEditingId(key.id)
                        setDraft(key.scopes ?? null)
                      }}
                    >
                      Permisos
                    </button>
                  )}{' '}
                  <button
                    type="button"
                    className={styles.danger}
                    disabled={pending}
                    aria-label={`Revocar ${key.label ?? `API Key ${key.id}`}`}
                    onClick={() => {
                      if (key.revoked_at !== null) {
                        toast.info('Esta API Key ya está revocada')
                        return
                      }
                      onRevoke(key.id)
                    }}
                  >
                    Revocar
                  </button>
                </td>
              </tr>
              {editingId === key.id && (
                <tr>
                  <td colSpan={6}>
                    <ScopePicker
                      idPrefix={`edit-scopes-${key.id}`}
                      value={draft}
                      onChange={setDraft}
                      disabled={saving}
                    />
                    <button
                      type="button"
                      disabled={saving || !isValidScopes(draft)}
                      onClick={() => void save(key.id)}
                    >
                      {saving ? 'Guardando…' : 'Guardar permisos'}
                    </button>{' '}
                    <button type="button" disabled={saving} onClick={() => setEditingId(null)}>
                      Cancelar
                    </button>
                  </td>
                </tr>
              )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

import { API_KEY_PERMISSIONS } from '../types/apiKey.ts'
import styles from '../pages/ApiKeysPage.module.css'

type ScopePickerProps = {
  /** null = permisos completos (los de su dueño); arreglo = permisos elegidos. */
  value: string[] | null
  onChange: (value: string[] | null) => void
  disabled?: boolean
  /** Prefijo para ids únicos cuando hay varios selectores en pantalla. */
  idPrefix: string
}

/**
 * Selector de permisos de una API Key. Por defecto "completos": todo lo que
 * permita el rol de su dueño. Los personalizados solo pueden recortar.
 */
export function ScopePicker({ value, onChange, disabled, idPrefix }: ScopePickerProps) {
  const custom = value !== null
  const toggle = (name: string) => {
    if (value === null) return
    onChange(
      value.includes(name) ? value.filter((item) => item !== name) : [...value, name],
    )
  }

  return (
    <fieldset disabled={disabled} className={styles.hint} style={{ border: 'none', padding: 0, margin: 0 }}>
      <legend>Permisos de la clave</legend>
      <label htmlFor={`${idPrefix}-full`}>
        <input
          id={`${idPrefix}-full`}
          type="radio"
          name={`${idPrefix}-mode`}
          checked={!custom}
          onChange={() => onChange(null)}
        />{' '}
        Permisos completos
      </label>
      <p className={styles.hint}>
        Todo lo que permita el rol de su dueño. Se puede cambiar después sin
        reemitir la clave.
      </p>
      <label htmlFor={`${idPrefix}-custom`}>
        <input
          id={`${idPrefix}-custom`}
          type="radio"
          name={`${idPrefix}-mode`}
          checked={custom}
          onChange={() => onChange(['READ'])}
        />{' '}
        Personalizados
      </label>
      {custom && (
        <div role="group" aria-label="Permisos personalizados">
          {API_KEY_PERMISSIONS.map((permission) => (
            <label key={permission.name} htmlFor={`${idPrefix}-${permission.name}`} style={{ display: 'block' }}>
              <input
                id={`${idPrefix}-${permission.name}`}
                type="checkbox"
                checked={value.includes(permission.name)}
                onChange={() => toggle(permission.name)}
              />{' '}
              {permission.name} — {permission.description}
            </label>
          ))}
          {value.length === 0 && (
            <p role="alert" className={styles.error}>
              Selecciona al menos un permiso
            </p>
          )}
        </div>
      )}
    </fieldset>
  )
}

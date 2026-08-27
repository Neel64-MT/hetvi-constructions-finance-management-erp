import type { ReactNode } from 'react'
import { Inbox } from 'lucide-react'

// ---- Badges ----------------------------------------------------------------

export function StatusBadge({ status }: { status: string }) {
  const cls = status === 'active' ? 'badge--active' : 'badge--inactive'
  return <span className={`badge badge--dot ${cls}`}>{status}</span>
}

export function Badge({ kind, children }: { kind: string; children: ReactNode }) {
  return <span className={`badge badge--${kind}`}>{children}</span>
}

// ---- Page header -----------------------------------------------------------

export function PageHeader({
  title, desc, actions,
}: { title: string; desc?: string; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1 className="page-header__title">{title}</h1>
        {desc && <p className="page-header__desc">{desc}</p>}
      </div>
      {actions && <div className="page-header__actions">{actions}</div>}
    </div>
  )
}

// ---- Empty state -----------------------------------------------------------

export function EmptyState({
  title = 'Nothing here yet', desc, icon, action,
}: { title?: string; desc?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <div className="empty-state__icon">{icon ?? <Inbox size={26} />}</div>
      <div className="empty-state__title">{title}</div>
      {desc && <div className="empty-state__desc">{desc}</div>}
      {action ? <div className="empty-state__action" style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  )
}

// ---- Info row (detail views) ----------------------------------------------

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="info-row">
      <span className="info-row__label">{label}</span>
      <span className="info-row__value">{value}</span>
    </div>
  )
}

// ---- Field wrapper ---------------------------------------------------------

export function Field({
  label, required, hint, error, full, disabled, children,
}: {
  label: string
  required?: boolean
  hint?: string
  error?: string
  full?: boolean
  /** Visually marks the field as non-editable (pair with disabled inputs). */
  disabled?: boolean
  children: ReactNode
}) {
  return (
    <div className={`field ${full ? 'field--full' : ''}${disabled ? ' field--locked' : ''}`}>
      <label className="field__label">
        {label}
        {required && !disabled && <span className="req">*</span>}
      </label>
      {children}
      {error ? <span className="field__error">{error}</span> : hint ? <span className="field__hint">{hint}</span> : null}
    </div>
  )
}

// ---- Radio group -----------------------------------------------------------

export function RadioGroup<T extends string>({
  value, onChange, options, disabled,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string; variant?: 'credit' | 'debit' }[]
  disabled?: boolean
}) {
  return (
    <div className={`radio-row${disabled ? ' radio-row--disabled' : ''}`}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          className={`radio ${value === o.value ? 'active' : ''} ${o.variant ? `radio--${o.variant}` : ''}`}
          onClick={() => { if (!disabled) onChange(o.value) }}
          disabled={disabled}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { CONDITION_LABELS, valueShown, type FilterValue } from '../../../lib/spreadsheet/filterOps'
import {
  CONDITION_ARGS,
  FILTER_LIMITS,
  type FilterColumn,
  type FilterCondition,
  type FilterConditionType,
} from '../../../lib/spreadsheet/sheetRules'

export interface FilterChoice {
  condition?: FilterCondition
  /** Values shown in the list (the others keep their previous state). */
  listed: Set<string>
  /** Listed values the user unchecked. */
  unchecked: Set<string>
}

interface Props {
  rect: DOMRect
  title: string
  column: FilterColumn | undefined
  values: FilterValue[]
  onApply: (choice: FilterChoice) => void
  onClose: () => void
}

const MAX_LISTED = 500
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/g

const labelOf = (key: string) => (key === '' ? '(Blanks)' : key)

/** Google Sheets style filter popup: filter by condition and by values. */
export default function FilterMenu({ rect, title, column, values, onApply, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [condType, setCondType] = useState<FilterConditionType | ''>(column?.condition?.type ?? '')
  const [a, setA] = useState(column?.condition?.a ?? '')
  const [b, setB] = useState(column?.condition?.b ?? '')
  const [query, setQuery] = useState('')
  const [checked, setChecked] = useState(() => new Set(values.filter((v) => valueShown(column, v.key)).map((v) => v.key)))

  const matching = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? values.filter((v) => labelOf(v.key).toLowerCase().includes(q)) : values
  }, [query, values])
  const shown = matching.length > MAX_LISTED ? matching.slice(0, MAX_LISTED) : matching

  const args = condType ? CONDITION_ARGS[condType] : 0
  const missingArg = (args >= 1 && !a.trim()) || (args >= 2 && !b.trim())

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = rect.bottom + 2
    const top = below + r.height > window.innerHeight - 8 && rect.top - r.height - 2 > 8 ? rect.top - r.height - 2 : below
    setPos({
      left: Math.max(4, Math.min(rect.right - r.width, window.innerWidth - r.width - 8)),
      top: Math.max(4, Math.min(top, window.innerHeight - r.height - 4)),
    })
    el.focus()
  }, [rect])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const openedAt = Date.now()
    const onScroll = (e: Event) => {
      if (Date.now() - openedAt > 200 && !ref.current?.contains(e.target as Node)) onClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [onClose])

  const setAll = (on: boolean) =>
    setChecked((prev) => {
      const next = new Set(prev)
      for (const v of matching) {
        if (on) next.add(v.key)
        else next.delete(v.key)
      }
      return next
    })

  const toggle = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })

  const apply = () => {
    if (missingArg) return
    const clean = (s: string) => s.replace(CONTROL_CHARS, ' ').slice(0, FILTER_LIMITS.MAX_ARG_LENGTH)
    const condition: FilterCondition | undefined = condType
      ? { type: condType, ...(args >= 1 ? { a: clean(a) } : {}), ...(args >= 2 ? { b: clean(b) } : {}) }
      : undefined
    const listed = new Set(values.map((v) => v.key))
    const unchecked = new Set(values.filter((v) => !checked.has(v.key)).map((v) => v.key))
    onApply({ condition, listed, unchecked })
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    } else if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'checkbox') {
      e.preventDefault()
      apply()
    }
  }

  const checkedCount = values.reduce((n, v) => n + (checked.has(v.key) ? 1 : 0), 0)

  return (
    <div
      ref={ref}
      className="xs-filtermenu"
      style={pos ?? { left: rect.left, top: rect.bottom + 2, visibility: 'hidden' }}
      role="dialog"
      aria-label={`Filter ${title}`}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="xs-filtermenu__title">{title}</div>

      <section className="xs-filtermenu__section">
        <label className="xs-filtermenu__label" htmlFor="xs-filter-cond">Filter by condition</label>
        <select
          id="xs-filter-cond"
          className="input xs-filtermenu__input"
          value={condType}
          onChange={(e) => setCondType(e.target.value as FilterConditionType | '')}
        >
          <option value="">None</option>
          {CONDITION_LABELS.map((c) => (
            <option key={c.type} value={c.type}>{c.label}</option>
          ))}
        </select>
        {args >= 1 && (
          <input
            className="input xs-filtermenu__input"
            placeholder={args === 2 ? 'From' : 'Value'}
            aria-label={args === 2 ? 'From value' : 'Condition value'}
            maxLength={FILTER_LIMITS.MAX_ARG_LENGTH}
            value={a}
            onChange={(e) => setA(e.target.value)}
          />
        )}
        {args === 2 && (
          <input
            className="input xs-filtermenu__input"
            placeholder="To"
            aria-label="To value"
            maxLength={FILTER_LIMITS.MAX_ARG_LENGTH}
            value={b}
            onChange={(e) => setB(e.target.value)}
          />
        )}
      </section>

      <section className="xs-filtermenu__section">
        <div className="xs-filtermenu__label">Filter by values</div>
        <div className="xs-filtermenu__bulk">
          <button type="button" className="xs-linkbtn" onClick={() => setAll(true)}>Select all</button>
          <span aria-hidden>·</span>
          <button type="button" className="xs-linkbtn" onClick={() => setAll(false)}>Clear</button>
          <span className="muted xs-filtermenu__count">{checkedCount} of {values.length} selected</span>
        </div>
        <input
          className="input xs-filtermenu__input"
          placeholder="Search values"
          aria-label="Search values"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <ul className="xs-filtermenu__list" aria-label="Values">
          {shown.length === 0 && <li className="muted xs-filtermenu__empty">No matching values</li>}
          {shown.map((v) => (
            <li key={v.key}>
              <label className="xs-filtermenu__item">
                <input type="checkbox" checked={checked.has(v.key)} onChange={() => toggle(v.key)} />
                <span className={`xs-filtermenu__text${v.key === '' ? ' muted' : ''}`}>{labelOf(v.key)}</span>
                <span className="muted xs-filtermenu__n">{v.count}</span>
              </label>
            </li>
          ))}
          {matching.length > shown.length && (
            <li className="muted xs-filtermenu__empty">
              Showing the first {MAX_LISTED} of {matching.length.toLocaleString()} values. Search to find others.
            </li>
          )}
        </ul>
      </section>

      <div className="xs-filtermenu__actions">
        <button type="button" className="btn btn--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="btn btn--sm btn--primary" onClick={apply} disabled={missingArg}>OK</button>
      </div>
    </div>
  )
}

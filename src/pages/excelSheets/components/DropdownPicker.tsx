import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { DEFAULT_CHIP_COLOR } from '../../../lib/spreadsheet/dropdownOps'
import type { DropdownOption, DropdownRule } from '../../../lib/spreadsheet/sheetRules'

interface Props {
  rect: DOMRect
  rule: DropdownRule
  /** Option currently in the cell, if any. */
  current: string | null
  onPick: (option: DropdownOption | null) => void
  onClose: () => void
}

const SEARCH_FROM = 8

/** Option list shown under a dropdown cell (Google Sheets style chips). */
export default function DropdownPicker({ rect, rule, current, onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [query, setQuery] = useState('')
  const [pos, setPos] = useState({ left: rect.left, top: rect.bottom + 2 })
  const items = useMemo(() => {
    const q = query.trim().toLowerCase()
    return q ? rule.options.filter((o) => o.value.toLowerCase().includes(q)) : rule.options
  }, [query, rule.options])
  const [active, setActive] = useState(() => Math.max(0, rule.options.findIndex((o) => o.value === current)))
  const showSearch = rule.options.length >= SEARCH_FROM

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const r = el.getBoundingClientRect()
    const below = rect.bottom + 2
    const top = below + r.height > window.innerHeight - 8 && rect.top - r.height - 2 > 8 ? rect.top - r.height - 2 : below
    setPos({ left: Math.max(4, Math.min(rect.left, window.innerWidth - r.width - 8)), top: Math.max(4, top) })
    if (showSearch) el.querySelector<HTMLInputElement>('input')?.focus()
    else el.focus()
  }, [rect, showSearch])

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose()
    }
    const openedAt = Date.now()
    const onScroll = (e: Event) => {
      // The grid may still be scrolling the clicked cell into view right after opening.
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

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onClose()
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (items.length) setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const option = items[active]
      if (option) onPick(option)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      onClose()
    }
  }

  return (
    <div
      ref={ref}
      className="xs-ddpick"
      style={pos}
      role="dialog"
      aria-label="Choose a value"
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
    >
      {showSearch && (
        <input
          className="input xs-ddpick__search"
          placeholder="Search"
          aria-label="Search options"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
        />
      )}
      <ul ref={listRef} className="xs-ddpick__list" role="listbox" aria-label={`${rule.options.length} options`}>
        {items.length === 0 && <li className="muted xs-ddpick__empty">No matching options</li>}
        {items.map((o, i) => (
          <li
            key={o.value}
            data-index={i}
            role="option"
            aria-selected={o.value === current}
            className={`xs-ddpick__item${i === active ? ' is-active' : ''}${o.value === current ? ' is-current' : ''}`}
            onMouseEnter={() => setActive(i)}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(o)}
          >
            <span className="xs-chip xs-chip--static" style={{ background: o.color ?? DEFAULT_CHIP_COLOR }}>
              <span className="xs-chip__text">{o.value}</span>
            </span>
          </li>
        ))}
      </ul>
      {current !== null && (
        <button type="button" className="xs-menu-item xs-ddpick__clear" onMouseDown={(e) => e.preventDefault()} onClick={() => onPick(null)}>
          Clear
        </button>
      )}
    </div>
  )
}

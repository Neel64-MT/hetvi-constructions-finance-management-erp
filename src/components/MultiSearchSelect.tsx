import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'
import type { Option } from './SearchSelect'

interface MultiSearchSelectProps {
  options: Option[]
  values: string[]
  onChange: (values: string[]) => void
  placeholder?: string
  disabled?: boolean
  id?: string
}

/** Multi-value searchable select with removable chips. */
export default function MultiSearchSelect({
  options,
  values,
  onChange,
  placeholder = 'Select…',
  disabled,
  id,
}: MultiSearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [focusIdx, setFocusIdx] = useState(0)
  const [menuRect, setMenuRect] = useState<{ top: number; left: number; width: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const selected = useMemo(
    () => values.map((v) => options.find((o) => o.value === v) ?? { value: v, label: v }),
    [options, values],
  )

  const available = useMemo(
    () => options.filter((o) => !values.includes(o.value)),
    [options, values],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return available
    return available.filter(
      (o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q),
    )
  }, [available, query])

  const syncMenuRect = () => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setMenuRect({ top: rect.bottom + 5, left: rect.left, width: rect.width })
  }

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  useEffect(() => {
    if (!open) {
      setMenuRect(null)
      return
    }
    syncMenuRect()
    const onScroll = () => syncMenuRect()
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onScroll)
    }
  }, [open])

  useEffect(() => {
    setFocusIdx(0)
  }, [query, open])

  const add = (value: string) => {
    if (values.includes(value)) return
    onChange([...values, value])
    setQuery('')
    inputRef.current?.focus()
  }

  const remove = (value: string) => {
    onChange(values.filter((v) => v !== value))
  }

  return (
    <div className={`search-select${disabled ? ' search-select--disabled' : ''}`} ref={rootRef}>
      <div
        className="search-select__control"
        style={{ flexWrap: 'wrap', minHeight: 38, height: 'auto', gap: 4, padding: '4px 8px' }}
        onClick={() => {
          if (disabled) return
          setOpen(true)
          inputRef.current?.focus()
          syncMenuRect()
        }}
      >
        {selected.map((s) => (
          <span
            key={s.value}
            className="chip"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              padding: '2px 6px',
              borderRadius: 6,
              background: 'var(--surface-2, #eef2f7)',
              fontSize: 12,
            }}
          >
            {s.label}
            {!disabled && (
              <button
                type="button"
                className="icon-btn"
                style={{ padding: 0, width: 14, height: 14 }}
                aria-label={`Remove ${s.label}`}
                onClick={(e) => {
                  e.stopPropagation()
                  remove(s.value)
                }}
              >
                <X size={12} />
              </button>
            )}
          </span>
        ))}
        <input
          id={id}
          ref={inputRef}
          className="search-select__input"
          style={{ flex: 1, minWidth: 80 }}
          value={open ? query : selected.length ? '' : ''}
          placeholder={selected.length ? '' : placeholder}
          disabled={disabled}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!open) setOpen(true)
          }}
          onFocus={() => {
            if (!disabled) {
              setOpen(true)
              syncMenuRect()
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Backspace' && !query && values.length) {
              remove(values[values.length - 1]!)
              return
            }
            if (e.key === 'Escape') {
              setOpen(false)
              return
            }
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setOpen(true)
              setFocusIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setFocusIdx((i) => Math.max(i - 1, 0))
            }
            if (e.key === 'Enter' && open && filtered[focusIdx]) {
              e.preventDefault()
              add(filtered[focusIdx]!.value)
            }
          }}
        />
        <ChevronDown size={16} className="search-select__chevron" />
      </div>
      {open &&
        menuRect &&
        createPortal(
          <div
            ref={menuRef}
            className="search-select__menu"
            style={{
              position: 'fixed',
              top: menuRect.top,
              left: menuRect.left,
              width: menuRect.width,
              zIndex: 10000,
            }}
          >
            {filtered.length === 0 ? (
              <div className="search-select__empty">No options</div>
            ) : (
              filtered.map((o, idx) => (
                <button
                  key={o.value}
                  type="button"
                  className={`search-select__option${idx === focusIdx ? ' search-select__option--focus' : ''}`}
                  onMouseEnter={() => setFocusIdx(idx)}
                  onClick={() => add(o.value)}
                >
                  <span>{o.label}</span>
                  {o.hint ? <span className="muted">{o.hint}</span> : null}
                </button>
              ))
            )}
          </div>,
          document.body,
        )}
    </div>
  )
}

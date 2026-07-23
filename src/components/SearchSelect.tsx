import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown, X } from 'lucide-react'

export interface Option {
  value: string
  label: string
  hint?: string
}

interface SearchSelectProps {
  options: Option[]
  value?: string | null
  onChange: (value: string | null) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  id?: string
}

/** Searchable autocomplete select (all master pickers use this). */
export default function SearchSelect({
  options, value, onChange, placeholder = 'Select…', disabled, clearable = true, id,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [focusIdx, setFocusIdx] = useState(0)
  const [menuRect, setMenuRect] = useState<{ top: number; left: number; width: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const syncMenuRect = () => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setMenuRect({ top: rect.bottom + 5, left: rect.left, width: rect.width })
  }

  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return options
    return options.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q))
  }, [options, query])

  useEffect(() => {
    if (!open) return
    const onClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onClick)
    return () => document.removeEventListener('mousedown', onClick)
  }, [open])

  useEffect(() => {
    if (!open) {
      setMenuRect(null)
      return
    }
    setQuery('')
    setFocusIdx(0)
    syncMenuRect()
    const t = window.setTimeout(() => inputRef.current?.focus(), 10)
    const onLayout = () => syncMenuRect()
    window.addEventListener('resize', onLayout)
    window.addEventListener('scroll', onLayout, true)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener('resize', onLayout)
      window.removeEventListener('scroll', onLayout, true)
    }
  }, [open])

  const pick = (v: string) => {
    onChange(v)
    setOpen(false)
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocusIdx((i) => Math.min(i + 1, filtered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFocusIdx((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); if (filtered[focusIdx]) pick(filtered[focusIdx].value) }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="ss" ref={rootRef}>
      <button
        type="button"
        id={id}
        className={`ss__control ${selected ? '' : 'placeholder'}`}
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? selected.label : placeholder}
        </span>
        {selected && clearable && !disabled ? (
          <span
            className="ss__clear"
            role="button"
            aria-label="Clear"
            onClick={(e) => { e.stopPropagation(); onChange(null) }}
          >
            <X size={14} />
          </span>
        ) : (
          <ChevronDown className="ss__chevron" size={15} />
        )}
      </button>

      {open && menuRect && createPortal(
        <div
          className="ss__menu ss__menu--portal"
          style={{ top: menuRect.top, left: menuRect.left, width: menuRect.width }}
        >
          <div className="ss__search">
            <input
              ref={inputRef}
              value={query}
              onChange={(e) => { setQuery(e.target.value); setFocusIdx(0) }}
              onKeyDown={onKeyDown}
              placeholder="Type to search…"
            />
          </div>
          <div className="ss__options">
            {filtered.length === 0 && <div className="ss__empty">No matches</div>}
            {filtered.map((o, i) => (
              <div
                key={o.value}
                className={`ss__option ${o.value === value ? 'selected' : ''} ${i === focusIdx ? 'focused' : ''}`}
                onMouseEnter={() => setFocusIdx(i)}
                onClick={() => pick(o.value)}
              >
                <span>{o.label}</span>
                {o.hint && <span className="muted">{o.hint}</span>}
              </div>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </div>
  )
}

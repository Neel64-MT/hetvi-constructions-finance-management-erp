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
  /** Label to show when `value` is set but not (yet) in `options`. */
  selectedLabel?: string
  /** When search has no matches, offer creating with the typed query. */
  onCreateOption?: (query: string) => void
  createOptionLabel?: (query: string) => string
}

/** Searchable autocomplete select (all master pickers use this). */
export default function SearchSelect({
  options, value, onChange, placeholder = 'Select…', disabled, clearable = true, id,
  selectedLabel, onCreateOption, createOptionLabel,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [focusIdx, setFocusIdx] = useState(0)
  const [menuRect, setMenuRect] = useState<{ top: number; left: number; width: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const syncMenuRect = () => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    setMenuRect({ top: rect.bottom + 5, left: rect.left, width: rect.width })
  }

  const selected = useMemo(() => {
    const found = options.find((o) => o.value === value)
    if (found) return found
    if (value && selectedLabel) return { value, label: selectedLabel }
    return undefined
  }, [options, value, selectedLabel])

  const listOptions = useMemo(() => {
    if (!selected || options.some((o) => o.value === selected.value)) return options
    return [selected, ...options]
  }, [options, selected])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return listOptions
    return listOptions.filter((o) => o.label.toLowerCase().includes(q) || o.hint?.toLowerCase().includes(q))
  }, [listOptions, query])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      // Menu is portaled to document.body — must not treat option clicks as "outside".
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
    setQuery('')
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setFocusIdx((i) => Math.min(i + 1, filtered.length - 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setFocusIdx((i) => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') {
      e.preventDefault()
      if (filtered[focusIdx]) pick(filtered[focusIdx].value)
      else if (onCreateOption && query.trim() && filtered.length === 0) {
        const q = query.trim()
        setOpen(false)
        setQuery('')
        onCreateOption(q)
      }
    }
    else if (e.key === 'Escape') setOpen(false)
  }

  return (
    <div className="ss" ref={rootRef}>
      <button
        type="button"
        id={id}
        className={`ss__control ${selected ? '' : 'placeholder'}${disabled ? ' is-disabled' : ''}`}
        onClick={() => !disabled && setOpen((o) => !o)}
        disabled={disabled}
        aria-disabled={disabled || undefined}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selected ? selected.label : placeholder}
        </span>
        {selected && clearable && !disabled ? (
          <span
            className="ss__clear"
            role="button"
            aria-label="Clear"
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation() }}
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
          ref={menuRef}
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
            {filtered.length === 0 && !onCreateOption && <div className="ss__empty">No matches</div>}
            {filtered.length === 0 && onCreateOption && (
              query.trim() ? (
                <div
                  className="ss__option focused"
                  onPointerDown={(e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    const q = query.trim()
                    setOpen(false)
                    setQuery('')
                    onCreateOption(q)
                  }}
                >
                  <span>
                    {createOptionLabel
                      ? createOptionLabel(query.trim())
                      : `Create “${query.trim()}”`}
                  </span>
                </div>
              ) : (
                <div className="ss__empty">No matches</div>
              )
            )}
            {filtered.map((o, i) => (
              <div
                key={o.value}
                className={`ss__option ${o.value === value ? 'selected' : ''} ${i === focusIdx ? 'focused' : ''}`}
                onMouseEnter={() => setFocusIdx(i)}
                onPointerDown={(e) => {
                  // Apply selection on pointerdown so it wins over outside-close races.
                  e.preventDefault()
                  e.stopPropagation()
                  pick(o.value)
                }}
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

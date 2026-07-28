import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search } from 'lucide-react'
import * as searchApi from '../api/resources/search'
import type { SearchHitDto } from '../api/commonTypes'
import { ApiError } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { canSearch } from '../lib/permissions'
import { isApiEnabled } from '../config/env'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'

const TYPE_LABELS: Record<string, string> = {
  users: 'Users',
  bills: 'Bills',
  investments: 'Investments',
  loans: 'Loans',
  agencies: 'Agencies',
  districts: 'Districts',
  banks: 'Banks',
  categories: 'Categories',
  partners: 'Partners',
}

function routeForHit(hit: SearchHitDto): string | null {
  switch (hit.type) {
    case 'users':
      return '/admin/users'
    case 'bills':
      return `/bills/inward/${hit.id}`
    case 'investments':
      return `/investors/investments/${hit.id}`
    case 'loans':
      return `/loans/${hit.id}`
    case 'agencies':
      return '/masters/agencies'
    case 'districts':
      return '/masters/districts'
    case 'banks':
      return '/masters/banks'
    case 'categories':
      return '/masters/categories'
    case 'partners':
      return '/masters/partners'
    default:
      return null
  }
}

export default function GlobalSearch() {
  const { user, logout } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [items, setItems] = useState<SearchHitDto[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const enabled = isApiEnabled() && canSearch(user)

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim()), 300)
    return () => window.clearTimeout(t)
  }, [q])

  useEffect(() => {
    if (!enabled) return
    if (debounced.length < 2) {
      setItems([])
      return
    }

    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    setLoading(true)

    ;(async () => {
      try {
        const result = await searchApi.globalSearch({ q: debounced, limit: 8 })
        if (ac.signal.aborted) return
        setItems(result.items)
        setOpen(true)
      } catch (e) {
        if (ac.signal.aborted) return
        if (e instanceof ApiError && e.status === 401) {
          await logout()
          return
        }
        if (e instanceof ApiError && e.status === 403) return
        toast(messageFromApi(e, 'Search failed'), 'error')
      } finally {
        if (!ac.signal.aborted) setLoading(false)
      }
    })()

    return () => ac.abort()
  }, [debounced, enabled, logout, toast])

  useEffect(() => {
    const onDoc = (ev: MouseEvent) => {
      if (!rootRef.current?.contains(ev.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const grouped = useMemo(() => {
    const map = new Map<string, SearchHitDto[]>()
    for (const hit of items) {
      const list = map.get(hit.type) ?? []
      list.push(hit)
      map.set(hit.type, list)
    }
    return [...map.entries()]
  }, [items])

  if (!enabled) return null

  const pick = (hit: SearchHitDto) => {
    const to = routeForHit(hit)
    setOpen(false)
    setQ('')
    if (to) navigate(to)
  }

  return (
    <div ref={rootRef} style={{ position: 'relative', minWidth: 220, maxWidth: 360, flex: 1 }}>
      <div className="search-box" style={{ width: '100%' }}>
        <Search size={15} />
        <input
          value={q}
          placeholder="Search users, bills, loans…"
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => { if (items.length) setOpen(true) }}
        />
      </div>
      {open && (debounced.length >= 2) && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% + 6px)',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 12,
            boxShadow: '0 12px 32px rgba(0,0,0,.12)',
            zIndex: 50,
            maxHeight: 400,
            overflow: 'auto',
            padding: 8,
          }}
        >
          {loading && items.length === 0 && (
            <div className="muted" style={{ padding: 12, fontSize: 13 }}>Searching…</div>
          )}
          {!loading && items.length === 0 && (
            <div className="muted" style={{ padding: 12, fontSize: 13 }}>No results</div>
          )}
          {grouped.map(([type, hits]) => (
            <div key={type} style={{ marginBottom: 8 }}>
              <div className="muted" style={{ fontSize: 11, fontWeight: 650, padding: '4px 8px', textTransform: 'uppercase', letterSpacing: 0.4 }}>
                {TYPE_LABELS[type] ?? type}
              </div>
              {hits.map((hit) => (
                <button
                  key={`${hit.type}-${hit.id}`}
                  type="button"
                  onClick={() => pick(hit)}
                  style={{
                    display: 'block',
                    width: '100%',
                    textAlign: 'left',
                    border: 'none',
                    background: 'transparent',
                    borderRadius: 8,
                    padding: '8px 10px',
                    cursor: 'pointer',
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'var(--surface-2)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
                >
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{hit.title}</div>
                  {hit.subtitle && (
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{hit.subtitle}</div>
                  )}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

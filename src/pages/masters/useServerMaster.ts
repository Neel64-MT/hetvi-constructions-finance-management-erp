import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isApiEnabled } from '../../config/env'
import { MASTER_API, listFilterKey } from '../../api/masterApi'
import type { MasterListParams } from '../../api/listParams'
import { ApiError } from '../../api/client'
import { useCollection } from '../../data/hooks'
import { getCollection, insert, remove, update } from '../../data/store'
import type { MasterConfig } from './masterConfigs'
import type { CollectionName, Status } from '../../types'

type Row = Record<string, any>

function rowIsActive(row: Row, statusField: 'status' | 'isActive'): boolean {
  if (statusField === 'isActive') return row.isActive !== false
  return row.status !== 'inactive'
}

export function useServerMaster(config: MasterConfig) {
  const apiResource = config.apiResource
  const apiMode = !!apiResource && isApiEnabled()
  const localRows = useCollection(config.collection) as unknown as Row[]
  const statusField = config.statusField ?? 'status'

  const [items, setItems] = useState<Row[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [activeCount, setActiveCount] = useState(0)
  const [inactiveCount, setInactiveCount] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [parentFilter, setParentFilter] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const refreshRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  const filterKey = apiResource ? listFilterKey(apiResource) : null

  useEffect(() => () => {
    abortRef.current?.abort()
  }, [])

  const refresh = useCallback(async () => {
    if (!apiMode || !apiResource) return
    abortRef.current?.abort()
    const ac = new AbortController()
    abortRef.current = ac
    const token = ++refreshRef.current
    setLoading(true)
    try {
      const adapter = MASTER_API[apiResource]
      const params: MasterListParams & Record<string, unknown> = {
        page,
        limit,
        search: debouncedSearch || undefined,
        sortBy: 'name',
        sortOrder: 'asc',
      }
      if (filterKey && parentFilter) params[filterKey] = parentFilter

      const countBase: MasterListParams & Record<string, unknown> = {
        page: 1,
        limit: 1,
        search: debouncedSearch || undefined,
        sortBy: 'name',
        sortOrder: 'asc',
      }
      if (filterKey && parentFilter) countBase[filterKey] = parentFilter

      const [result, activeResult, inactiveResult] = await Promise.all([
        adapter.list(params, ac.signal),
        adapter.list({ ...countBase, status: 'active' }, ac.signal),
        adapter.list({ ...countBase, status: 'inactive' }, ac.signal),
      ])
      if (token !== refreshRef.current || ac.signal.aborted) return
      setItems(result.items as Row[])
      setTotal(result.total)
      setTotalPages(result.totalPages)
      setActiveCount(activeResult.total)
      setInactiveCount(inactiveResult.total)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      throw e
    } finally {
      if (token === refreshRef.current) setLoading(false)
    }
  }, [apiMode, apiResource, page, limit, debouncedSearch, filterKey, parentFilter])

  useEffect(() => {
    if (apiMode) void refresh()
  }, [apiMode, refresh])

  const rows = useMemo(() => {
    if (apiMode) return items
    let list = localRows
    const filterField = config.fields.find((f) => f.filterable)
    if (filterField && parentFilter) {
      list = list.filter((r) => r[filterField.name] === parentFilter)
    }
    const q = debouncedSearch.trim().toLowerCase()
    if (q) list = list.filter((r) => String(r.name ?? '').toLowerCase().includes(q))
    return list
  }, [apiMode, items, localRows, config.fields, parentFilter, debouncedSearch])

  const pagedRows = useMemo(() => {
    if (apiMode) return rows
    const start = (page - 1) * limit
    return rows.slice(start, start + limit)
  }, [apiMode, rows, page, limit])

  const displayTotal = apiMode ? total : rows.length
  const displayTotalPages = apiMode ? totalPages : Math.max(1, Math.ceil(rows.length / limit))
  const localActiveCount = useMemo(
    () => rows.filter((r) => rowIsActive(r, statusField)).length,
    [rows, statusField],
  )
  const displayActiveCount = apiMode ? activeCount : localActiveCount
  const displayInactiveCount = apiMode ? inactiveCount : rows.length - localActiveCount

  const fetchById = useCallback(
    async (id: string): Promise<Row> => {
      if (apiMode && apiResource) {
        const row = await MASTER_API[apiResource].get(id)
        return row as Row
      }
      const found = localRows.find((r) => r.id === id)
      if (!found) throw new Error('Not found')
      return found
    },
    [apiMode, apiResource, localRows],
  )

  const createRow = useCallback(
    async (payload: Row): Promise<Row | undefined> => {
      if (apiMode && apiResource) {
        setSaving(true)
        try {
          const created = await MASTER_API[apiResource].create(payload as Record<string, unknown>)
          await refresh()
          return created as Row
        } finally {
          setSaving(false)
        }
      }
      return insert(config.collection, payload as never) as Row
    },
    [apiMode, apiResource, config.collection, refresh],
  )

  const updateRow = useCallback(
    async (id: string, payload: Row) => {
      if (apiMode && apiResource) {
        setSaving(true)
        try {
          await MASTER_API[apiResource].update(id, payload as Record<string, unknown>)
          await refresh()
        } finally {
          setSaving(false)
        }
        return
      }
      update(config.collection, id, payload as never)
    },
    [apiMode, apiResource, config.collection, refresh],
  )

  const toggleRowStatus = useCallback(
    async (row: Row) => {
      const active = rowIsActive(row, statusField)
      if (apiMode && apiResource) {
        await MASTER_API[apiResource].setStatus(row.id, !active)
        await refresh()
        return
      }
      if (statusField === 'isActive') {
        update(config.collection, row.id, { isActive: !active } as never)
      } else {
        const next: Status = active ? 'inactive' : 'active'
        update(config.collection, row.id, { status: next } as never)
      }
    },
    [apiMode, apiResource, config.collection, refresh, statusField],
  )

  const deleteRow = useCallback(
    async (id: string) => {
      if (apiMode && apiResource) {
        await MASTER_API[apiResource].remove(id)
        await refresh()
        return
      }
      remove(config.collection, id)
    },
    [apiMode, apiResource, config.collection, refresh],
  )

  const handleApiError = (err: unknown): { fields: Record<string, string>; message: string } => {
    const message = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Request failed'
    const fields: Record<string, string> = {}
    if (err instanceof ApiError && Array.isArray(err.errors)) {
      for (const e of err.errors as { field?: string; message?: string }[]) {
        if (e.field && e.message) fields[e.field] = e.message
      }
    }
    return { fields, message }
  }

  const countReferences = (row: Row): { count: number; label: string } => {
    let count = 0
    const labels: string[] = []
    for (const ref of config.referencedBy) {
      const coll = getCollection(ref.collection) as unknown as Row[]
      const n = coll.filter((r) => ref.fields.some((f) => r[f] === row.id)).length
      if (n > 0) {
        count += n
        labels.push(`${n} ${ref.label}`)
      }
    }
    return { count, label: labels.join(', ') }
  }

  return {
    apiMode,
    rows: pagedRows,
    allRowsForCounts: apiMode ? items : localRows,
    page,
    setPage,
    limit,
    setLimit,
    total: displayTotal,
    totalPages: displayTotalPages,
    activeCount: displayActiveCount,
    inactiveCount: displayInactiveCount,
    search,
    setSearch,
    parentFilter,
    setParentFilter,
    loading,
    saving,
    refresh,
    fetchById,
    createRow,
    updateRow,
    toggleRowStatus,
    deleteRow,
    handleApiError,
    countReferences,
    statusField,
    filterKey,
  }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import type { SpreadsheetListParams, SpreadsheetScope, SpreadsheetSummary } from '../../../api/excelSheetTypes'
import { listSpreadsheets } from '../../../api/resources/excelSheets'
import { messageFromApi } from '../../../lib/apiErrors'
import { useDebouncedValue } from '../../../lib/useDebouncedValue'

export function useSpreadsheetList() {
  const [scope, setScope] = useState<SpreadsheetScope>('all')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [sortBy, setSortBy] = useState<NonNullable<SpreadsheetListParams['sortBy']>>('updatedAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [items, setItems] = useState<SpreadsheetSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const debouncedSearch = useDebouncedValue(search.trim(), 350)
  const abortRef = useRef<AbortController | null>(null)

  const refresh = useCallback(async () => {
    abortRef.current?.abort()
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    try {
      const res = await listSpreadsheets(
        { page, limit, search: debouncedSearch || undefined, scope, sortBy, sortOrder },
        ctrl.signal,
      )
      if (ctrl.signal.aborted) return
      setItems(res.items)
      setTotal(res.total)
      setError(null)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(messageFromApi(e, 'Could not load spreadsheets'))
    } finally {
      if (!ctrl.signal.aborted) setLoading(false)
    }
  }, [page, limit, debouncedSearch, scope, sortBy, sortOrder])

  useEffect(() => {
    void refresh()
    return () => abortRef.current?.abort()
  }, [refresh])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, scope, limit])

  return {
    scope, setScope,
    search, setSearch,
    page, setPage,
    limit, setLimit,
    sortBy, setSortBy,
    sortOrder, setSortOrder,
    items, total, loading, error,
    refresh,
  }
}

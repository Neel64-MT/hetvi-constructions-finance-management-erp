import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { fetchAllPages } from '../../api/listParams'
import type { InvestorListParams } from '../../api/investmentTypes'
import * as investorsApi from '../../api/resources/investors'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import {
  dtoToInvestorRow,
  investorFormToCreateBody,
  investorFormToUpdateBody,
  type ApiInvestorForm,
  type InvestorRow,
} from '../../lib/investmentMappers'
import type { Status } from '../../types'

export interface InvestorListFilters {
  status: '' | Status
}

function filtersToQuery(
  filters: InvestorListFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
): InvestorListParams {
  return {
    page,
    limit,
    search: debouncedSearch || undefined,
    status: filters.status || undefined,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  }
}

export function useServerInvestors() {
  const [items, setItems] = useState<InvestorRow[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const refreshRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  useEffect(() => () => {
    abortRef.current?.abort()
  }, [])

  const refresh = useCallback(
    async (filters: InvestorListFilters = { status: '' }) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const params = filtersToQuery(filters, page, limit, debouncedSearch)
        const result = await investorsApi.listInvestors(params, ac.signal)
        if (token !== refreshRef.current || ac.signal.aborted) return
        setItems(result.items.map(dtoToInvestorRow))
        setTotal(result.total)
        setTotalPages(result.totalPages)
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        throw e
      } finally {
        if (token === refreshRef.current) setLoading(false)
      }
    },
    [page, limit, debouncedSearch],
  )

  const createInvestor = useCallback(async (form: ApiInvestorForm) => {
    setSaving(true)
    try {
      const dto = await investorsApi.createInvestor(investorFormToCreateBody(form))
      return dtoToInvestorRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const updateInvestor = useCallback(async (id: string, form: ApiInvestorForm) => {
    setSaving(true)
    try {
      const dto = await investorsApi.updateInvestor(id, investorFormToUpdateBody(form))
      return dtoToInvestorRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const removeInvestor = useCallback(async (id: string) => {
    setSaving(true)
    try {
      await investorsApi.deleteInvestor(id)
    } finally {
      setSaving(false)
    }
  }, [])

  const getInvestor = useCallback(async (id: string) => {
    const dto = await investorsApi.getInvestor(id)
    return dtoToInvestorRow(dto)
  }, [])

  /** Active investors for dropdowns (all pages). */
  const loadActiveInvestors = useCallback(async () => {
    const all = await fetchAllPages(
      (pageNum, pageLimit) =>
        investorsApi.listInvestors({
          page: pageNum,
          limit: pageLimit,
          status: 'active',
          sortBy: 'name',
          sortOrder: 'asc',
        }),
      100,
    )
    return all.map(dtoToInvestorRow)
  }, [])

  /** All investors for filter dropdowns. */
  const loadAllInvestors = useCallback(async () => {
    const all = await fetchAllPages(
      (pageNum, pageLimit) =>
        investorsApi.listInvestors({
          page: pageNum,
          limit: pageLimit,
          sortBy: 'name',
          sortOrder: 'asc',
        }),
      100,
    )
    return all.map(dtoToInvestorRow)
  }, [])

  const parseApiError = useCallback((e: unknown) => ({
    fieldErrors: fieldErrorsFromApi(e),
    message: messageFromApi(e),
    status: e instanceof ApiError ? e.status : 0,
  }), [])

  return {
    items,
    page,
    setPage,
    limit,
    setLimit,
    total,
    totalPages,
    search,
    setSearch,
    debouncedSearch,
    loading,
    saving,
    refresh,
    createInvestor,
    updateInvestor,
    removeInvestor,
    getInvestor,
    loadActiveInvestors,
    loadAllInvestors,
    parseApiError,
  }
}

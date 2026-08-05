import { useCallback, useEffect, useRef, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { ApiError } from '../../api/client'
import type { BillListParams, BillReportSummary } from '../../api/billTypes'
import * as billsApi from '../../api/resources/bills'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import {
  apiFormToCreateBody,
  apiFormToUpdateBody,
  dtoToBillRow,
  settlementFormToBody,
  settlementFormToUpdateBody,
  type ApiBillForm,
  type ApiSettlementForm,
  type BillRow,
} from '../../lib/billMappers'
import type { BillDirection, BillKind, BillStatus } from '../../types'

export interface BillListFilters {
  from: string
  to: string
  agencyId: string | null
  siteId: string | null
  billKind: '' | BillKind
  status?: '' | BillStatus
}

function filtersToQuery(
  direction: BillDirection,
  filters: BillListFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
  siteName?: string,
): BillListParams {
  return {
    page,
    limit,
    search: debouncedSearch || undefined,
    direction,
    fromDate: filters.from || undefined,
    toDate: filters.to || undefined,
    agencyId: filters.agencyId ?? undefined,
    siteName,
    billKind: filters.billKind || undefined,
    status: filters.status || undefined,
    sortBy: 'createdAt',
    sortOrder: 'desc',
  }
}

export function useServerBills(direction: BillDirection) {
  const [items, setItems] = useState<BillRow[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [kpi, setKpi] = useState<BillReportSummary | null>(null)
  const refreshRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch, direction])

  useEffect(() => () => {
    abortRef.current?.abort()
  }, [])

  const refresh = useCallback(
    async (filters: BillListFilters, siteName?: string) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const params = filtersToQuery(direction, filters, page, limit, debouncedSearch, siteName)
        const reportParams = {
          direction,
          fromDate: filters.from || undefined,
          toDate: filters.to || undefined,
          agencyId: filters.agencyId ?? undefined,
          siteName,
        }
        const [result, summary] = await Promise.all([
          billsApi.listBills(params, ac.signal),
          billsApi.getBillReportSummary(reportParams, ac.signal),
        ])
        if (token !== refreshRef.current || ac.signal.aborted) return
        setItems(result.items.map(dtoToBillRow))
        setTotal(result.total)
        setTotalPages(result.totalPages)
        setKpi(summary)
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        throw e
      } finally {
        if (token === refreshRef.current) setLoading(false)
      }
    },
    [direction, page, limit, debouncedSearch],
  )

  const createBill = useCallback(async (form: ApiBillForm) => {
    setSaving(true)
    try {
      const dto = await billsApi.createBill(apiFormToCreateBody(form))
      return dtoToBillRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const updateBill = useCallback(async (id: string, form: ApiBillForm) => {
    setSaving(true)
    try {
      const dto = await billsApi.updateBill(id, apiFormToUpdateBody(form))
      return dtoToBillRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const removeBill = useCallback(async (id: string) => {
    setSaving(true)
    try {
      await billsApi.deleteBill(id)
    } finally {
      setSaving(false)
    }
  }, [])

  const createSettlement = useCallback(async (billId: string, form: ApiSettlementForm) => {
    setSaving(true)
    try {
      return await billsApi.createSettlement(billId, settlementFormToBody(form))
    } finally {
      setSaving(false)
    }
  }, [])

  const updateSettlement = useCallback(
    async (billId: string, settlementId: string, form: ApiSettlementForm) => {
      setSaving(true)
      try {
        return await billsApi.updateSettlement(billId, settlementId, settlementFormToUpdateBody(form))
      } finally {
        setSaving(false)
      }
    },
    [],
  )

  const removeSettlement = useCallback(async (billId: string, settlementId: string) => {
    setSaving(true)
    try {
      await billsApi.deleteSettlement(billId, settlementId)
    } finally {
      setSaving(false)
    }
  }, [])

  const getBill = useCallback(async (id: string) => {
    const dto = await billsApi.getBill(id)
    return dto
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
    kpi,
    refresh,
    createBill,
    updateBill,
    removeBill,
    createSettlement,
    updateSettlement,
    removeSettlement,
    getBill,
    parseApiError,
  }
}

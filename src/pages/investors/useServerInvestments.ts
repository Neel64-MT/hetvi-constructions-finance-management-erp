import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { InvestmentListParams } from '../../api/investmentTypes'
import * as investmentsApi from '../../api/resources/investments'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import {
  dtoToInvestmentRow,
  dtoToTransactionRow,
  investmentFormToCreateBody,
  investmentFormToUpdateBody,
  paymentFormToBody,
  paymentFormToUpdateBody,
  type ApiInvestmentForm,
  type ApiPaymentForm,
  type InvestmentRow,
  type TransactionRow,
} from '../../lib/investmentMappers'
import type { InvestmentStatus } from '../../types'

export interface InvestmentListFilters {
  investorId: string | null
  status: '' | InvestmentStatus
}

function filtersToQuery(
  filters: InvestmentListFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
): InvestmentListParams {
  return {
    page,
    limit,
    search: debouncedSearch || undefined,
    investorId: filters.investorId ?? undefined,
    status: filters.status || undefined,
    sortBy: 'date',
    sortOrder: 'desc',
  }
}

export function useServerInvestments() {
  const [items, setItems] = useState<InvestmentRow[]>([])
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
    async (filters: InvestmentListFilters) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const params = filtersToQuery(filters, page, limit, debouncedSearch)
        const result = await investmentsApi.listInvestments(params, ac.signal)
        if (token !== refreshRef.current || ac.signal.aborted) return
        setItems(result.items.map(dtoToInvestmentRow))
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

  const getInvestment = useCallback(async (id: string) => {
    const dto = await investmentsApi.getInvestment(id)
    return dto
  }, [])

  const createInvestment = useCallback(async (form: ApiInvestmentForm) => {
    setSaving(true)
    try {
      const dto = await investmentsApi.createInvestment(investmentFormToCreateBody(form))
      return dtoToInvestmentRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const updateInvestment = useCallback(async (id: string, form: ApiInvestmentForm) => {
    setSaving(true)
    try {
      const dto = await investmentsApi.updateInvestment(id, investmentFormToUpdateBody(form))
      return dtoToInvestmentRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const removeInvestment = useCallback(async (id: string) => {
    setSaving(true)
    try {
      await investmentsApi.deleteInvestment(id)
    } finally {
      setSaving(false)
    }
  }, [])

  const createTransaction = useCallback(async (investmentId: string, form: ApiPaymentForm) => {
    setSaving(true)
    try {
      return await investmentsApi.createTransaction(investmentId, paymentFormToBody(form))
    } finally {
      setSaving(false)
    }
  }, [])

  const updateTransaction = useCallback(
    async (investmentId: string, transactionId: string, form: ApiPaymentForm) => {
      setSaving(true)
      try {
        return await investmentsApi.updateTransaction(
          investmentId,
          transactionId,
          paymentFormToUpdateBody(form),
        )
      } finally {
        setSaving(false)
      }
    },
    [],
  )

  const removeTransaction = useCallback(async (investmentId: string, transactionId: string) => {
    setSaving(true)
    try {
      return await investmentsApi.deleteTransaction(investmentId, transactionId)
    } finally {
      setSaving(false)
    }
  }, [])

  const listTransactions = useCallback(async (investmentId: string): Promise<TransactionRow[]> => {
    const rows = await investmentsApi.listTransactions(investmentId)
    return rows.map(dtoToTransactionRow)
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
    getInvestment,
    createInvestment,
    updateInvestment,
    removeInvestment,
    createTransaction,
    updateTransaction,
    removeTransaction,
    listTransactions,
    parseApiError,
  }
}

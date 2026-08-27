import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { LoanListParams, LoanStatusDto, LoanTypeDto } from '../../api/loanTypes'
import * as loansApi from '../../api/resources/loans'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import {
  dtoToLoanRow,
  dtoToRepaymentRow,
  loanFormToCreateBody,
  loanFormToUpdateBody,
  repaymentFormToBody,
  repaymentFormToUpdateBody,
  type ApiLoanForm,
  type ApiRepaymentForm,
  type LoanRepaymentRow,
  type LoanRow,
} from '../../lib/loanMappers'
import type { LoanSource } from '../../types'

export interface LoanListFilters {
  loanType: '' | LoanTypeDto
  /** Maps to partyType: bank → bank; party → omitted (or individual/company if set) */
  loanSource: '' | LoanSource
  partyType: '' | 'individual' | 'company'
  lenderBankId: string | null
  agencyId: string | null
  status: '' | LoanStatusDto
  fromDate: string
  toDate: string
}

function filtersToQuery(
  filters: LoanListFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
): LoanListParams {
  let partyType: LoanListParams['partyType']
  if (filters.loanSource === 'bank') {
    partyType = 'bank'
  } else if (filters.loanSource === 'party') {
    partyType = filters.partyType || undefined
  } else if (filters.partyType) {
    partyType = filters.partyType
  }

  return {
    page,
    limit,
    search: debouncedSearch || undefined,
    loanType: filters.loanType || undefined,
    partyType,
    agencyId: filters.agencyId ?? undefined,
    lenderBankId: filters.lenderBankId ?? undefined,
    status: filters.status || undefined,
    fromDate: filters.fromDate || undefined,
    toDate: filters.toDate || undefined,
    sortBy: 'loanDate',
    sortOrder: 'desc',
  }
}

export function useServerLoans() {
  const [items, setItems] = useState<LoanRow[]>([])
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
  const inFlightKeyRef = useRef<string | null>(null)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const refresh = useCallback(
    async (filters: LoanListFilters) => {
      const params = filtersToQuery(filters, page, limit, debouncedSearch)
      const key = JSON.stringify(params)
      if (inFlightKeyRef.current === key) return

      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      inFlightKeyRef.current = key
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const result = await loansApi.listLoans(params, ac.signal)
        if (token !== refreshRef.current || ac.signal.aborted) return
        setItems(result.items.map(dtoToLoanRow))
        setTotal(result.total)
        setTotalPages(result.totalPages)
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        throw e
      } finally {
        if (inFlightKeyRef.current === key) inFlightKeyRef.current = null
        if (token === refreshRef.current) setLoading(false)
      }
    },
    [page, limit, debouncedSearch],
  )

  const getLoan = useCallback(async (id: string) => {
    return loansApi.getLoan(id)
  }, [])

  const createLoan = useCallback(async (form: ApiLoanForm) => {
    setSaving(true)
    try {
      const dto = await loansApi.createLoan(loanFormToCreateBody(form))
      return dtoToLoanRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const updateLoan = useCallback(async (id: string, form: ApiLoanForm) => {
    setSaving(true)
    try {
      const dto = await loansApi.updateLoan(id, loanFormToUpdateBody(form))
      return dtoToLoanRow(dto)
    } finally {
      setSaving(false)
    }
  }, [])

  const removeLoan = useCallback(async (id: string) => {
    setSaving(true)
    try {
      await loansApi.deleteLoan(id)
    } finally {
      setSaving(false)
    }
  }, [])

  const createRepayment = useCallback(async (loanId: string, form: ApiRepaymentForm) => {
    setSaving(true)
    try {
      return await loansApi.createRepayment(loanId, repaymentFormToBody(form))
    } finally {
      setSaving(false)
    }
  }, [])

  const updateRepayment = useCallback(
    async (loanId: string, repaymentId: string, form: ApiRepaymentForm) => {
      setSaving(true)
      try {
        return await loansApi.updateRepayment(loanId, repaymentId, repaymentFormToUpdateBody(form))
      } finally {
        setSaving(false)
      }
    },
    [],
  )

  const removeRepayment = useCallback(async (loanId: string, repaymentId: string) => {
    setSaving(true)
    try {
      return await loansApi.deleteRepayment(loanId, repaymentId)
    } finally {
      setSaving(false)
    }
  }, [])

  const listRepayments = useCallback(async (loanId: string): Promise<LoanRepaymentRow[]> => {
    const rows = await loansApi.listRepayments(loanId)
    return rows.map(dtoToRepaymentRow)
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
    getLoan,
    createLoan,
    updateLoan,
    removeLoan,
    createRepayment,
    updateRepayment,
    removeRepayment,
    listRepayments,
    parseApiError,
  }
}

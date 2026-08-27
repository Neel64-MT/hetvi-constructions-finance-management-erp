import { useCallback, useEffect, useRef, useState } from 'react'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { ApiError } from '../../api/client'
import type { FinanceListParams, FinanceListSummary } from '../../api/financeTypes'
import * as bankEntriesApi from '../../api/resources/bankEntries'
import * as cashEntriesApi from '../../api/resources/cashEntries'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'
import {
  bankFormToCreateBody,
  bankFormToUpdateBody,
  cashFormToCreateBody,
  cashFormToUpdateBody,
  ledgerToBankEntry,
  ledgerToCashEntry,
  type BankEntryRow,
  type BankFormLike,
  type CashEntryRow,
  type CashFormLike,
} from '../../lib/financeMappers'
import type { FlowType } from '../../types'
import type { SortOrder } from '../../lib/tableSort'

export type RegisterKind = 'bank' | 'cash'

export interface BankRegisterFilters {
  bankId: string | null
  siteId?: string | null
  refSiteId?: string | null
  vendorId?: string | null
  categoryId?: string | null
  entryType: '' | 'credit' | 'debit'
  capexOpex?: '' | 'capex' | 'opex' | 'other'
  from: string
  to: string
}

export interface CashRegisterFilters {
  flowType: '' | FlowType
  subCategoryId: string | null
  from: string
  to: string
}

function apiSortForRequest(kind: RegisterKind, sortBy: string, sortOrder: SortOrder) {
  if (kind === 'cash' && (sortBy === 'createdAt' || sortBy === 'date' || sortBy === 'title' || sortBy === 'site')) {
    return { sortBy, sortOrder }
  }
  if (kind === 'bank' && (sortBy === 'createdAt' || sortBy === 'date' || sortBy === 'title')) {
    return { sortBy, sortOrder }
  }
  return { sortBy: 'createdAt', sortOrder: 'desc' as const }
}

function filtersToQuery(
  kind: RegisterKind,
  filters: BankRegisterFilters | CashRegisterFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
  sortBy: string,
  sortOrder: SortOrder,
): FinanceListParams {
  const apiSort = apiSortForRequest(kind, sortBy, sortOrder)
  const base: FinanceListParams = {
    page,
    limit,
    search: debouncedSearch || undefined,
    fromDate: filters.from || undefined,
    toDate: filters.to || undefined,
    sortBy: apiSort.sortBy,
    sortOrder: apiSort.sortOrder,
  }
  if (kind === 'bank') {
    const f = filters as BankRegisterFilters
    return {
      ...base,
      bankId: f.bankId ?? undefined,
      siteId: f.siteId ?? undefined,
      refSiteId: f.refSiteId ?? undefined,
      vendorId: f.vendorId ?? undefined,
      categoryId: f.categoryId ?? undefined,
      entryType: f.entryType || undefined,
      capexOpex: f.capexOpex || undefined,
    }
  }
  const f = filters as CashRegisterFilters
  return {
    ...base,
    flowType: f.flowType || undefined,
    subCategoryId: f.subCategoryId ?? undefined,
  }
}

export function useServerRegister(kind: RegisterKind) {
  const [items, setItems] = useState<(BankEntryRow | CashEntryRow)[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [sortBy, setSortBy] = useState('createdAt')
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc')
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [summary, setSummary] = useState<FinanceListSummary | undefined>()
  const [periodTotals, setPeriodTotals] = useState({
    totalIncome: 0,
    totalExpense: 0,
    incomeCount: 0,
    expenseCount: 0,
  })
  const refreshRef = useRef(0)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  useEffect(() => () => {
    abortRef.current?.abort()
  }, [])

  const setSort = useCallback((nextSortBy: string, nextSortOrder: SortOrder) => {
    setSortBy(nextSortBy)
    setSortOrder(nextSortOrder)
    setPage(1)
  }, [])

  const refresh = useCallback(
    async (filters: BankRegisterFilters | CashRegisterFilters) => {
      abortRef.current?.abort()
      const ac = new AbortController()
      abortRef.current = ac
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const params = filtersToQuery(kind, filters, page, limit, debouncedSearch, sortBy, sortOrder)
        const result =
          kind === 'bank'
            ? await bankEntriesApi.listBankEntries(params, ac.signal)
            : await cashEntriesApi.listCashEntries(params, ac.signal)
        if (token !== refreshRef.current || ac.signal.aborted) return
        const rows =
          kind === 'bank'
            ? result.items.map(ledgerToBankEntry)
            : result.items.map(ledgerToCashEntry)
        setItems(rows)
        setTotal(result.total)
        setTotalPages(result.totalPages)
        setSummary(result.summary)
        setPeriodTotals({
          totalIncome: result.summary?.incomeTotal ?? 0,
          totalExpense: result.summary?.expenseTotal ?? 0,
          incomeCount: result.summary?.incomeCount ?? 0,
          expenseCount: result.summary?.expenseCount ?? 0,
        })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        throw e
      } finally {
        if (token === refreshRef.current) setLoading(false)
      }
    },
    [kind, page, limit, debouncedSearch, sortBy, sortOrder],
  )

  const createEntry = useCallback(
    async (form: BankFormLike | CashFormLike) => {
      setSaving(true)
      try {
        if (kind === 'bank') {
          const dto = await bankEntriesApi.createBankEntry(bankFormToCreateBody(form as BankFormLike))
          return ledgerToBankEntry(dto)
        }
        const dto = await cashEntriesApi.createCashEntry(cashFormToCreateBody(form as CashFormLike))
        return ledgerToCashEntry(dto)
      } finally {
        setSaving(false)
      }
    },
    [kind],
  )

  const updateEntry = useCallback(
    async (id: string, form: BankFormLike | CashFormLike) => {
      setSaving(true)
      try {
        if (kind === 'bank') {
          const dto = await bankEntriesApi.updateBankEntry(id, bankFormToUpdateBody(form as BankFormLike))
          return ledgerToBankEntry(dto)
        }
        const dto = await cashEntriesApi.updateCashEntry(id, cashFormToUpdateBody(form as CashFormLike))
        return ledgerToCashEntry(dto)
      } finally {
        setSaving(false)
      }
    },
    [kind],
  )

  const removeEntry = useCallback(
    async (id: string) => {
      setSaving(true)
      try {
        if (kind === 'bank') await bankEntriesApi.deleteBankEntry(id)
        else await cashEntriesApi.deleteCashEntry(id)
      } finally {
        setSaving(false)
      }
    },
    [kind],
  )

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
    sortBy,
    sortOrder,
    setSort,
    loading,
    saving,
    summary,
    periodTotals,
    refresh,
    createEntry,
    updateEntry,
    removeEntry,
    parseApiError: (e: unknown) => ({
      fieldErrors: fieldErrorsFromApi(e),
      message: messageFromApi(e),
      status: e instanceof ApiError ? e.status : 0,
    }),
  }
}

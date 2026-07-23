import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { FinanceListParams, FinanceListSummary } from '../../api/financeTypes'
import * as bankEntriesApi from '../../api/resources/bankEntries'
import * as cashEntriesApi from '../../api/resources/cashEntries'
import { fetchAllPages } from '../../api/listParams'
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
import { registerTotals } from '../../lib/calc'
import type { FlowType } from '../../types'

export type RegisterKind = 'bank' | 'cash'

export interface BankRegisterFilters {
  bankId: string | null
  entryType: '' | 'credit' | 'debit'
  from: string
  to: string
}

export interface CashRegisterFilters {
  flowType: '' | FlowType
  subCategoryId: string | null
  from: string
  to: string
}

function filtersToQuery(
  kind: RegisterKind,
  filters: BankRegisterFilters | CashRegisterFilters,
  page: number,
  limit: number,
  debouncedSearch: string,
): FinanceListParams {
  const base: FinanceListParams = {
    page,
    limit,
    search: debouncedSearch || undefined,
    fromDate: filters.from || undefined,
    toDate: filters.to || undefined,
    sortBy: 'date',
    sortOrder: 'desc',
  }
  if (kind === 'bank') {
    const f = filters as BankRegisterFilters
    return {
      ...base,
      bankId: f.bankId ?? undefined,
      entryType: f.entryType || undefined,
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
  const [debouncedSearch, setDebouncedSearch] = useState('')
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

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => {
    setPage(1)
  }, [debouncedSearch])

  const refresh = useCallback(
    async (filters: BankRegisterFilters | CashRegisterFilters) => {
      const token = ++refreshRef.current
      setLoading(true)
      try {
        const params = filtersToQuery(kind, filters, page, limit, debouncedSearch)
        const result =
          kind === 'bank'
            ? await bankEntriesApi.listBankEntries(params)
            : await cashEntriesApi.listCashEntries(params)
        if (token !== refreshRef.current) return
        const rows =
          kind === 'bank'
            ? result.items.map(ledgerToBankEntry)
            : result.items.map(ledgerToCashEntry)
        setItems(rows)
        setTotal(result.total)
        setTotalPages(result.totalPages)
        setSummary(result.summary)

        const aggParams = { ...params, page: 1, limit: 100 }
        const fetchPage = (p: number, lim: number) => {
          const q = { ...aggParams, page: p, limit: lim }
          return kind === 'bank'
            ? bankEntriesApi.listBankEntries(q)
            : cashEntriesApi.listCashEntries(q)
        }
        const all = await fetchAllPages(fetchPage, 100)
        if (token !== refreshRef.current) return
        const mapped =
          kind === 'bank'
            ? all.map(ledgerToBankEntry)
            : all.map(ledgerToCashEntry)
        const totals = registerTotals(
          mapped.map((e) => ({ entryType: e.entryType, amount: e.amount })),
          0,
        )
        setPeriodTotals({
          totalIncome: totals.totalIncome,
          totalExpense: totals.totalExpense,
          incomeCount: totals.incomeCount,
          expenseCount: totals.expenseCount,
        })
      } finally {
        if (token === refreshRef.current) setLoading(false)
      }
    },
    [kind, page, limit, debouncedSearch],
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

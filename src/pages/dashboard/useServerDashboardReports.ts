import { useCallback, useEffect, useRef, useState } from 'react'
import type { DashboardBalanceSheet, DashboardPnl } from '../../api/dashboardTypes'
import * as dashboardApi from '../../api/resources/dashboard'
import type { BalanceSheetData, PnlSheetData, PnlSummary } from '../../lib/calc'

const emptyPnl = (): PnlSummary => ({
  incomeBySite: [],
  expenseBySite: [],
  totalIncome: 0,
  totalExpense: 0,
  profit: 0,
})

const emptyBalanceSheet = (): BalanceSheetData => ({
  capital: { title: 'Capital Account', lines: [], total: 0 },
  bankLoans: { title: 'Bank CC', lines: [], total: 0 },
  partyLoans: { title: 'Loan Taken A/c', lines: [], total: 0 },
  profit: 0,
  totalLiabilities: 0,
  fixedAssets: { title: 'Investment Payouts', lines: [], total: 0 },
  balances: { title: 'Balance', lines: [], total: 0 },
  loansGiven: { title: 'Loan / Advance', lines: [], total: 0 },
  secondaryAssets: { title: 'Secondary Asset', lines: [], total: 0 },
  totalAssets: 0,
  balanced: true,
  difference: 0,
})

function mapPnl(dto: DashboardPnl): PnlSummary {
  return {
    incomeBySite: dto.incomeBySite.map((r) => ({
      siteId: r.siteId,
      categoryId: r.categoryId,
      name: r.name,
      value: r.value,
    })),
    expenseBySite: dto.expenseBySite.map((r) => ({
      siteId: r.siteId,
      categoryId: r.categoryId,
      name: r.name,
      value: r.value,
    })),
    totalIncome: dto.totalIncome,
    totalExpense: dto.totalExpense,
    profit: dto.profit,
  }
}

function mapSitePnl(dto: DashboardPnl): PnlSheetData {
  return {
    incomeByCategory: dto.incomeBySite.map((r) => ({
      categoryId: r.categoryId,
      name: r.name,
      value: r.value,
    })),
    expenseByCategory: dto.expenseBySite.map((r) => ({
      categoryId: r.categoryId,
      name: r.name,
      value: r.value,
    })),
    totalIncome: dto.totalIncome,
    totalExpense: dto.totalExpense,
    profit: dto.profit,
  }
}

function mapBalanceSheet(dto: DashboardBalanceSheet): BalanceSheetData {
  return {
    capital: dto.capital,
    bankLoans: dto.bankLoans,
    partyLoans: dto.partyLoans,
    profit: dto.profit,
    totalLiabilities: dto.totalLiabilities,
    fixedAssets: dto.fixedAssets,
    balances: dto.balances,
    loansGiven: dto.loansGiven,
    secondaryAssets: dto.secondaryAssets ?? { title: 'Secondary Asset', lines: [], total: 0 },
    totalAssets: dto.totalAssets,
    balanced: dto.balanced,
    difference: dto.difference,
  }
}

export function useServerDashboardReports(from: string, to: string, siteId: string | null) {
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const [pnl, setPnl] = useState<PnlSummary>(emptyPnl)
  const [sitePnl, setSitePnl] = useState<PnlSheetData | null>(null)
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetData>(emptyBalanceSheet)
  const tokenRef = useRef(0)

  const loadReports = useCallback(async (rangeFrom: string, rangeTo: string, drillSiteId: string | null) => {
    const token = ++tokenRef.current
    setLoading(true)
    try {
      const range = { fromDate: rangeFrom, toDate: rangeTo }
      const [pnlDto, balanceDto] = await Promise.all([
        dashboardApi.getDashboardPnl(
          drillSiteId ? { ...range, siteId: drillSiteId } : range,
        ),
        dashboardApi.getDashboardBalanceSheet(range),
      ])
      if (token !== tokenRef.current) return

      if (drillSiteId) {
        setSitePnl(mapSitePnl(pnlDto))
      } else {
        setPnl(mapPnl(pnlDto))
        setSitePnl(null)
      }
      setBalanceSheet(mapBalanceSheet(balanceDto))
      setError(null)
    } catch (e) {
      if (token !== tokenRef.current) return
      setError(e)
      throw e
    } finally {
      if (token === tokenRef.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadReports(from, to, siteId).catch(() => { /* surfaced via error state */ })
  }, [from, to, siteId, loadReports])

  const refresh = useCallback(async () => {
    await loadReports(from, to, siteId)
  }, [from, to, siteId, loadReports])

  return { loading, error, refresh, pnl, sitePnl, balanceSheet }
}

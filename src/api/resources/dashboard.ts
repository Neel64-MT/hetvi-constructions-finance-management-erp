import { apiRequest } from '../client'
import { buildQuery } from '../listParams'
import type {
  DashboardBalanceSheet,
  DashboardPnl,
  DashboardSummary,
} from '../dashboardTypes'

export async function getDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>('/dashboard/summary')
}

export async function getDashboardPnl(params: {
  fromDate: string
  toDate: string
  siteId?: string
}): Promise<DashboardPnl> {
  return apiRequest<DashboardPnl>(`/dashboard/pnl${buildQuery({
    fromDate: params.fromDate,
    toDate: params.toDate,
    siteId: params.siteId,
  })}`)
}

export async function getDashboardBalanceSheet(params: {
  fromDate: string
  toDate: string
}): Promise<DashboardBalanceSheet> {
  return apiRequest<DashboardBalanceSheet>(`/dashboard/balance-sheet${buildQuery({
    fromDate: params.fromDate,
    toDate: params.toDate,
  })}`)
}

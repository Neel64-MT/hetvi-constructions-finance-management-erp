import { apiRequest } from '../client'
import type { DashboardSummary } from '../dashboardTypes'

export async function getDashboardSummary(): Promise<DashboardSummary> {
  return apiRequest<DashboardSummary>('/dashboard/summary')
}

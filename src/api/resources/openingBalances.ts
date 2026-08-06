import { apiRequest } from '../client'
import type { OpeningBalancesSummary } from '../financeTypes'

export async function getOpeningBalances(): Promise<OpeningBalancesSummary> {
  return apiRequest<OpeningBalancesSummary>('/finance/opening-balances')
}

export async function patchCashOpeningBalance(openingCashBalance: number): Promise<OpeningBalancesSummary> {
  return apiRequest<OpeningBalancesSummary>('/finance/opening-balances/cash', {
    method: 'PATCH',
    body: { openingCashBalance },
  })
}

export async function patchBankOpeningBalance(
  bankId: string,
  openingBalance: number,
): Promise<{ bankId: string; openingBalance: number; currentBalance: number }> {
  return apiRequest<{ bankId: string; openingBalance: number; currentBalance: number }>(
    `/banks/${bankId}/opening-balance`,
    { method: 'PATCH', body: { openingBalance } },
  )
}

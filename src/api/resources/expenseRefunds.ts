import { apiRequest } from '../client'
import type { LedgerEntryDto } from '../financeTypes'

export interface CreateRefundBody {
  amount: number
  date: string
  title?: string
  reference?: string
  remarks?: string
}

export interface RefundResult {
  refund: LedgerEntryDto
  refundedTotal: number
  remainingRefundable: number
}

export interface RefundListResult {
  refunds: LedgerEntryDto[]
  expenseAmount: number
  refundedTotal: number
  remainingRefundable: number
}

export async function createExpenseRefund(expenseId: string, body: CreateRefundBody): Promise<RefundResult> {
  return apiRequest<RefundResult>(`/expenses/${expenseId}/refunds`, { method: 'POST', body })
}

export async function listExpenseRefunds(expenseId: string): Promise<RefundListResult> {
  return apiRequest<RefundListResult>(`/expenses/${expenseId}/refunds`)
}

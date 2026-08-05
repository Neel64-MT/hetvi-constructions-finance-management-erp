import { apiRequest } from '../client'
import { buildQuery } from '../listParams'
import type {
  CreateInvestmentBody,
  CreateInvestmentTransactionBody,
  InvestmentDto,
  InvestmentListParams,
  InvestmentListResult,
  InvestmentTransactionDeleteResult,
  InvestmentTransactionDto,
  InvestmentTransactionMutationResult,
  UpdateInvestmentBody,
  UpdateInvestmentTransactionBody,
} from '../investmentTypes'

function listQuery(params?: InvestmentListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    investorId: params?.investorId,
    status: params?.status,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    sortBy: params?.sortBy ?? 'date',
    sortOrder: params?.sortOrder ?? 'desc',
  })
}

export async function listInvestments(params?: InvestmentListParams, signal?: AbortSignal): Promise<InvestmentListResult> {
  return apiRequest<InvestmentListResult>(`/investments${listQuery(params)}`, { signal })
}

export async function getInvestment(id: string): Promise<InvestmentDto> {
  return apiRequest<InvestmentDto>(`/investments/${id}`)
}

export async function createInvestment(body: CreateInvestmentBody): Promise<InvestmentDto> {
  return apiRequest<InvestmentDto>('/investments', { method: 'POST', body })
}

export async function updateInvestment(id: string, body: UpdateInvestmentBody): Promise<InvestmentDto> {
  return apiRequest<InvestmentDto>(`/investments/${id}`, { method: 'PATCH', body })
}

export async function deleteInvestment(id: string): Promise<void> {
  await apiRequest<null>(`/investments/${id}`, { method: 'DELETE' })
}

export async function listTransactions(investmentId: string): Promise<InvestmentTransactionDto[]> {
  return apiRequest<InvestmentTransactionDto[]>(`/investments/${investmentId}/transactions`)
}

export async function createTransaction(
  investmentId: string,
  body: CreateInvestmentTransactionBody,
): Promise<InvestmentTransactionMutationResult> {
  return apiRequest<InvestmentTransactionMutationResult>(
    `/investments/${investmentId}/transactions`,
    { method: 'POST', body },
  )
}

export async function updateTransaction(
  investmentId: string,
  transactionId: string,
  body: UpdateInvestmentTransactionBody,
): Promise<InvestmentTransactionMutationResult> {
  return apiRequest<InvestmentTransactionMutationResult>(
    `/investments/${investmentId}/transactions/${transactionId}`,
    { method: 'PATCH', body },
  )
}

export async function deleteTransaction(
  investmentId: string,
  transactionId: string,
): Promise<InvestmentTransactionDeleteResult> {
  return apiRequest<InvestmentTransactionDeleteResult>(
    `/investments/${investmentId}/transactions/${transactionId}`,
    { method: 'DELETE' },
  )
}

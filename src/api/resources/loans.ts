import { apiRequest } from '../client'
import { buildQuery } from '../listParams'
import type {
  CreateLoanBody,
  CreateLoanRepaymentBody,
  LoanDto,
  LoanListParams,
  LoanListResult,
  LoanRepaymentDeleteResult,
  LoanRepaymentDto,
  LoanRepaymentMutationResult,
  UpdateLoanBody,
  UpdateLoanRepaymentBody,
} from '../loanTypes'

function listQuery(params?: LoanListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    loanType: params?.loanType,
    partyType: params?.partyType,
    agencyId: params?.agencyId,
    lenderBankId: params?.lenderBankId,
    status: params?.status,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    sortBy: params?.sortBy ?? 'loanDate',
    sortOrder: params?.sortOrder ?? 'desc',
  })
}

export async function listLoans(params?: LoanListParams, signal?: AbortSignal): Promise<LoanListResult> {
  return apiRequest<LoanListResult>(`/loans${listQuery(params)}`, { signal })
}

export async function getLoan(id: string): Promise<LoanDto> {
  return apiRequest<LoanDto>(`/loans/${id}`)
}

export async function createLoan(body: CreateLoanBody): Promise<LoanDto> {
  return apiRequest<LoanDto>('/loans', { method: 'POST', body })
}

export async function updateLoan(id: string, body: UpdateLoanBody): Promise<LoanDto> {
  return apiRequest<LoanDto>(`/loans/${id}`, { method: 'PATCH', body })
}

export async function deleteLoan(id: string): Promise<void> {
  await apiRequest<null>(`/loans/${id}`, { method: 'DELETE' })
}

export async function listRepayments(loanId: string): Promise<LoanRepaymentDto[]> {
  return apiRequest<LoanRepaymentDto[]>(`/loans/${loanId}/repayments`)
}

export async function createRepayment(
  loanId: string,
  body: CreateLoanRepaymentBody,
): Promise<LoanRepaymentMutationResult> {
  return apiRequest<LoanRepaymentMutationResult>(`/loans/${loanId}/repayments`, {
    method: 'POST',
    body,
  })
}

export async function updateRepayment(
  loanId: string,
  repaymentId: string,
  body: UpdateLoanRepaymentBody,
): Promise<LoanRepaymentMutationResult> {
  return apiRequest<LoanRepaymentMutationResult>(
    `/loans/${loanId}/repayments/${repaymentId}`,
    { method: 'PATCH', body },
  )
}

export async function deleteRepayment(
  loanId: string,
  repaymentId: string,
): Promise<LoanRepaymentDeleteResult> {
  return apiRequest<LoanRepaymentDeleteResult>(
    `/loans/${loanId}/repayments/${repaymentId}`,
    { method: 'DELETE' },
  )
}

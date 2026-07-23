import { apiRequest } from '../client'
import { buildQuery } from '../listParams'
import type {
  CreateInvestorBody,
  InvestorDto,
  InvestorListParams,
  InvestorListResult,
  UpdateInvestorBody,
} from '../investmentTypes'

function listQuery(params?: InvestorListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy ?? 'name',
    sortOrder: params?.sortOrder ?? 'asc',
  })
}

export async function listInvestors(params?: InvestorListParams, signal?: AbortSignal): Promise<InvestorListResult> {
  return apiRequest<InvestorListResult>(`/investors${listQuery(params)}`, { signal })
}

export async function getInvestor(id: string): Promise<InvestorDto> {
  return apiRequest<InvestorDto>(`/investors/${id}`)
}

export async function createInvestor(body: CreateInvestorBody): Promise<InvestorDto> {
  return apiRequest<InvestorDto>('/investors', { method: 'POST', body })
}

export async function updateInvestor(id: string, body: UpdateInvestorBody): Promise<InvestorDto> {
  return apiRequest<InvestorDto>(`/investors/${id}`, { method: 'PATCH', body })
}

export async function deleteInvestor(id: string): Promise<void> {
  await apiRequest<null>(`/investors/${id}`, { method: 'DELETE' })
}

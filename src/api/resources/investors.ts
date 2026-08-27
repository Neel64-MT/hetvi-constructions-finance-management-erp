import { apiRequest } from '../client'
import { buildQuery, fetchAllPages } from '../listParams'
import type {
  CreateInvestorBody,
  InvestorDto,
  InvestorListParams,
  InvestorListResult,
  UpdateInvestorBody,
} from '../investmentTypes'

/** Page size used by investor dropdowns (import mapping + investment forms). */
export const ACTIVE_INVESTORS_DROPDOWN_LIMIT = 200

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

/** Active investors for SearchSelect dropdowns. First request is page=1&limit=200. */
export async function listActiveInvestors(signal?: AbortSignal): Promise<InvestorDto[]> {
  return fetchAllPages(
    (page, limit) =>
      listInvestors(
        { page, limit, status: 'active', sortBy: 'name', sortOrder: 'asc' },
        signal,
      ),
    ACTIVE_INVESTORS_DROPDOWN_LIMIT,
  )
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

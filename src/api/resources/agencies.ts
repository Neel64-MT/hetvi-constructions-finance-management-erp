import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Agency, Status } from '../../types'

export type AgencyInput = { districtId?: string | null; name: string; status?: Status }

export type AgencyListParams = MasterListParams & { districtId?: string }

export async function listAgencies(params?: AgencyListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Agency>>(`/agencies${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
    districtId: params?.districtId,
  })}`, { signal })
}

export async function getAgency(id: string) {
  return apiRequest<Agency>(`/agencies/${id}`)
}

export async function createAgency(input: AgencyInput) {
  return apiRequest<Agency>('/agencies', { method: 'POST', body: input })
}

export async function updateAgency(id: string, patch: Partial<AgencyInput>) {
  return apiRequest<Agency>(`/agencies/${id}`, { method: 'PATCH', body: patch })
}

export async function setAgencyStatus(id: string, status: Status) {
  return apiRequest<Agency>(`/agencies/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteAgency(id: string) {
  await apiRequest<null>(`/agencies/${id}`, { method: 'DELETE' })
}

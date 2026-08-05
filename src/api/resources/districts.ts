import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { District, Status } from '../../types'

export type DistrictInput = { name: string; status?: Status }

export async function listDistricts(params?: MasterListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<District>>(`/districts${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getDistrict(id: string) {
  return apiRequest<District>(`/districts/${id}`)
}

export async function createDistrict(input: DistrictInput) {
  return apiRequest<District>('/districts', { method: 'POST', body: input })
}

export async function updateDistrict(id: string, patch: Partial<DistrictInput>) {
  return apiRequest<District>(`/districts/${id}`, { method: 'PATCH', body: patch })
}

export async function setDistrictStatus(id: string, status: Status) {
  return apiRequest<District>(`/districts/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteDistrict(id: string) {
  await apiRequest<null>(`/districts/${id}`, { method: 'DELETE' })
}

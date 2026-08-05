import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { SecondarySite, Status } from '../../types'

export type SecondarySiteInput = { name: string; siteId: string; status?: Status }

export async function listSecondarySites(params?: MasterListParams & { siteId?: string }, signal?: AbortSignal) {
  return apiRequest<Paginated<SecondarySite>>(`/secondary-sites${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    siteId: params?.siteId,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getSecondarySite(id: string) {
  return apiRequest<SecondarySite>(`/secondary-sites/${id}`)
}

export async function createSecondarySite(input: SecondarySiteInput) {
  return apiRequest<SecondarySite>('/secondary-sites', { method: 'POST', body: input })
}

export async function updateSecondarySite(id: string, patch: Partial<SecondarySiteInput>) {
  return apiRequest<SecondarySite>(`/secondary-sites/${id}`, { method: 'PATCH', body: patch })
}

export async function setSecondarySiteStatus(id: string, status: Status) {
  return apiRequest<SecondarySite>(`/secondary-sites/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteSecondarySite(id: string) {
  await apiRequest<null>(`/secondary-sites/${id}`, { method: 'DELETE' })
}

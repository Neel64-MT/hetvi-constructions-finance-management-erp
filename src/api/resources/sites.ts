import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Site, Status } from '../../types'

export type SiteInput = { name: string; status?: Status }

/** The API stores only name + status; form-only fields (district, notes) are not sent. */
function toSiteInput(body: Record<string, unknown>): Partial<SiteInput> {
  const input: Partial<SiteInput> = {}
  if (typeof body.name === 'string') input.name = body.name
  if (body.status === 'active' || body.status === 'inactive') input.status = body.status
  return input
}

export async function listSites(params?: MasterListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Site>>(`/sites${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getSite(id: string) {
  return apiRequest<Site>(`/sites/${id}`)
}

export async function createSite(body: Record<string, unknown>) {
  return apiRequest<Site>('/sites', { method: 'POST', body: toSiteInput(body) })
}

export async function updateSite(id: string, body: Record<string, unknown>) {
  return apiRequest<Site>(`/sites/${id}`, { method: 'PATCH', body: toSiteInput(body) })
}

export async function setSiteStatus(id: string, status: Status) {
  return apiRequest<Site>(`/sites/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteSite(id: string) {
  await apiRequest<null>(`/sites/${id}`, { method: 'DELETE' })
}

import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Partner, Status } from '../../types'

export type PartnerInput = {
  name: string
  contactPerson?: string
  mobile?: string
  email?: string
  gstNumber?: string
  panNumber?: string
  address?: string
  city?: string
  state?: string
  pincode?: string
  notes?: string
  status?: Status
}

export type PartnerListParams = MasterListParams

export async function listPartners(params?: PartnerListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Partner>>(`/partners${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getPartner(id: string) {
  return apiRequest<Partner>(`/partners/${id}`)
}

export async function createPartner(input: PartnerInput) {
  return apiRequest<Partner>('/partners', { method: 'POST', body: input })
}

export async function updatePartner(id: string, patch: Partial<PartnerInput>) {
  return apiRequest<Partner>(`/partners/${id}`, { method: 'PATCH', body: patch })
}

export async function setPartnerStatus(id: string, status: Status) {
  return apiRequest<Partner>(`/partners/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deletePartner(id: string) {
  await apiRequest<null>(`/partners/${id}`, { method: 'DELETE' })
}

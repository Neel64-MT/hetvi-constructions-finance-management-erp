import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Role, RoleDetail, Status } from '../../types'

export type RoleInput = { name: string; description?: string; isActive?: boolean }

export type RoleListParams = MasterListParams & { status?: Status }

export async function listRoles(params?: RoleListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Role>>(`/roles${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getRole(id: string) {
  return apiRequest<RoleDetail>(`/roles/${id}`)
}

export async function createRole(input: RoleInput) {
  return apiRequest<Role>('/roles', { method: 'POST', body: input })
}

export async function updateRole(id: string, patch: Partial<RoleInput>) {
  return apiRequest<Role>(`/roles/${id}`, { method: 'PATCH', body: patch })
}

export async function setRoleStatus(id: string, isActive: boolean) {
  return apiRequest<Role>(`/roles/${id}/status`, { method: 'PATCH', body: { isActive } })
}

export async function deleteRole(id: string) {
  await apiRequest<null>(`/roles/${id}`, { method: 'DELETE' })
}

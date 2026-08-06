import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { AdminUser } from '../../types'

export type UserCreateInput = {
  name: string
  email: string
  password: string
  roleId: string
  phone?: string
  districtId?: string | null
  agencyId?: string | null
  isActive?: boolean
}

export type UserUpdateInput = Partial<Omit<UserCreateInput, 'password'>> & { password?: string }

export type UserListParams = MasterListParams & {
  isActive?: boolean
  roleId?: string
  districtId?: string
  agencyId?: string
}

export async function listUsers(params?: UserListParams) {
  return apiRequest<Paginated<AdminUser>>(`/users${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
    isActive: params?.isActive === undefined ? undefined : params.isActive ? 'true' : 'false',
    roleId: params?.roleId,
    districtId: params?.districtId,
    agencyId: params?.agencyId,
  })}`)
}

export async function getUser(id: string) {
  return apiRequest<AdminUser>(`/users/${id}`)
}

export async function createUser(input: UserCreateInput) {
  return apiRequest<AdminUser>('/users', { method: 'POST', body: input })
}

export async function updateUser(id: string, patch: UserUpdateInput) {
  return apiRequest<AdminUser>(`/users/${id}`, { method: 'PATCH', body: patch })
}

export async function setUserStatus(id: string, isActive: boolean) {
  return apiRequest<AdminUser>(`/users/${id}/status`, { method: 'PATCH', body: { isActive } })
}

export async function deleteUser(id: string) {
  await apiRequest<null>(`/users/${id}`, { method: 'DELETE' })
}

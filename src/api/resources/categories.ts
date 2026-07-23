import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Category, Status } from '../../types'

export type CategoryInput = { name: string; status?: Status }

export async function listCategories(params?: MasterListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Category>>(`/categories${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getCategory(id: string) {
  return apiRequest<Category>(`/categories/${id}`)
}

export async function createCategory(input: CategoryInput) {
  return apiRequest<Category>('/categories', { method: 'POST', body: input })
}

export async function updateCategory(id: string, patch: Partial<CategoryInput>) {
  return apiRequest<Category>(`/categories/${id}`, { method: 'PATCH', body: patch })
}

export async function setCategoryStatus(id: string, status: Status) {
  return apiRequest<Category>(`/categories/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteCategory(id: string) {
  await apiRequest<null>(`/categories/${id}`, { method: 'DELETE' })
}

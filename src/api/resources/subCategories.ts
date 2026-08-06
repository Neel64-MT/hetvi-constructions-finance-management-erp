import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { SubCategory, Status } from '../../types'

export type SubCategoryInput = { categoryId: string; name: string; status?: Status }

export type SubCategoryListParams = MasterListParams & { categoryId?: string }

export async function listSubCategories(params?: SubCategoryListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<SubCategory>>(`/sub-categories${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
    categoryId: params?.categoryId,
  })}`, { signal })
}

export async function getSubCategory(id: string) {
  return apiRequest<SubCategory>(`/sub-categories/${id}`)
}

export async function createSubCategory(input: SubCategoryInput) {
  return apiRequest<SubCategory>('/sub-categories', { method: 'POST', body: input })
}

export async function updateSubCategory(id: string, patch: Partial<SubCategoryInput>) {
  return apiRequest<SubCategory>(`/sub-categories/${id}`, { method: 'PATCH', body: patch })
}

export async function setSubCategoryStatus(id: string, status: Status) {
  return apiRequest<SubCategory>(`/sub-categories/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteSubCategory(id: string) {
  await apiRequest<null>(`/sub-categories/${id}`, { method: 'DELETE' })
}

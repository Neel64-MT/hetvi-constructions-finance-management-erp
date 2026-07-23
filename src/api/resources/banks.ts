import { apiRequest } from '../client'
import { buildQuery, type MasterListParams } from '../listParams'
import type { Paginated } from '../types'
import type { Bank, Status } from '../../types'

export type BankInput = Omit<Bank, 'id' | 'createdAt' | 'status'> & { status?: Status }

export async function listBanks(params?: MasterListParams, signal?: AbortSignal) {
  return apiRequest<Paginated<Bank>>(`/banks${buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    status: params?.status,
    sortBy: params?.sortBy,
    sortOrder: params?.sortOrder,
  })}`, { signal })
}

export async function getBank(id: string): Promise<Bank> {
  return apiRequest<Bank>(`/banks/${id}`)
}

export async function createBank(input: BankInput): Promise<Bank> {
  return apiRequest<Bank>('/banks', { method: 'POST', body: input })
}

export async function updateBank(id: string, patch: Partial<BankInput>): Promise<Bank> {
  return apiRequest<Bank>(`/banks/${id}`, { method: 'PATCH', body: patch })
}

export async function setBankStatus(id: string, status: Status): Promise<Bank> {
  return apiRequest<Bank>(`/banks/${id}/status`, { method: 'PATCH', body: { status } })
}

export async function deleteBank(id: string): Promise<void> {
  await apiRequest<null>(`/banks/${id}`, { method: 'DELETE' })
}

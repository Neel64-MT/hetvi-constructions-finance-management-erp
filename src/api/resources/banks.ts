import { apiRequest } from '../client'
import type { Paginated } from '../types'
import type { Bank, Status } from '../../types'

export type BankInput = Omit<Bank, 'id' | 'createdAt' | 'status'> & { status?: Status }

export async function listBanks(params?: { page?: number; limit?: number; search?: string; status?: Status }) {
  const q = new URLSearchParams()
  q.set('page', String(params?.page ?? 1))
  q.set('limit', String(params?.limit ?? 100))
  if (params?.search) q.set('search', params.search)
  if (params?.status) q.set('status', params.status)
  return apiRequest<Paginated<Bank>>(`/banks?${q.toString()}`)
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

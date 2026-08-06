import { apiRequest } from '../client'
import type { ApiSettings } from '../../types'

export async function getSettings(): Promise<ApiSettings> {
  return apiRequest<ApiSettings>('/settings')
}

export async function patchSettings(patch: Partial<ApiSettings>): Promise<ApiSettings> {
  return apiRequest<ApiSettings>('/settings', { method: 'PATCH', body: patch })
}

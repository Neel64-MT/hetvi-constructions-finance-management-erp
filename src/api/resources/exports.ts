import { apiDownload, apiRequest } from '../client'
import type { ExportBody } from '../commonTypes'

export async function listExportResources(): Promise<{ resources: string[] }> {
  return apiRequest<{ resources: string[] }>('/exports')
}

/** Binary export attachment (csv / excel / pdf). */
export async function createExport(body: ExportBody) {
  return apiDownload('/exports', { method: 'POST', body })
}

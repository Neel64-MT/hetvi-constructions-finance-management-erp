import { apiRequest, apiUpload } from '../client'
import type { ImportResultDto } from '../commonTypes'

export async function listImportResources(): Promise<{ resources: string[] }> {
  return apiRequest<{ resources: string[] }>('/imports')
}

export async function runImport(
  resource: string,
  file: File,
  options: { dryRun?: boolean; onProgress?: (pct: number) => void } = {},
): Promise<ImportResultDto> {
  const formData = new FormData()
  formData.append('file', file)
  const dryRun = options.dryRun === false ? 'false' : 'true'
  return apiUpload<ImportResultDto>(`/imports/${encodeURIComponent(resource)}?dryRun=${dryRun}`, formData, {
    onProgress: options.onProgress,
  })
}

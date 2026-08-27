import { apiDownload, apiRequest, apiUpload } from '../client'
import type {
  CashEntryImportJobDto,
  CashEntryImportRetryMode,
  CashEntryImportRowDto,
  ListCashEntryImportJobsParams,
  ListCashEntryImportRowsParams,
  ResolveMasterMappings,
  UnresolvedMastersResponse,
} from '../cashEntryImportTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

const BASE = '/imports/cash-entries'

export async function uploadCashEntryImport(
  file: File,
  options: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<CashEntryImportJobDto> {
  const formData = new FormData()
  formData.append('file', file)
  return apiUpload<CashEntryImportJobDto>(`${BASE}/upload`, formData, {
    onProgress: options.onProgress,
    signal: options.signal,
  })
}

export async function listCashEntryImportJobs(
  params?: ListCashEntryImportJobsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<CashEntryImportJobDto>>(
    `${BASE}/jobs${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getCashEntryImportJob(jobId: string, signal?: AbortSignal) {
  return apiRequest<CashEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}`,
    { signal },
  )
}

export async function listCashEntryImportRows(
  jobId: string,
  params?: ListCashEntryImportRowsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<CashEntryImportRowDto>>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/rows${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getUnresolvedMasters(jobId: string, signal?: AbortSignal) {
  return apiRequest<UnresolvedMastersResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/unresolved-masters`,
    { signal },
  )
}

export async function resolveMasters(jobId: string, mappings: ResolveMasterMappings) {
  return apiRequest<UnresolvedMastersResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resolve-masters`,
    { method: 'POST', body: mappings },
  )
}

export async function resumeCashEntryImportJob(jobId: string) {
  return apiRequest<CashEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resume`,
    { method: 'POST' },
  )
}

export async function createCashImportSecondarySite(name: string, siteId: string) {
  return apiRequest<{ id: string; name: string; status: string; siteId: string }>(
    `${BASE}/masters/secondary-sites`,
    { method: 'POST', body: { name, siteId } },
  )
}

export async function createCashImportSite(name: string, parentSiteId?: string | null) {
  return apiRequest<{ id: string; name: string; status: string; parentSiteId?: string | null }>(
    `${BASE}/masters/sites`,
    { method: 'POST', body: { name, ...(parentSiteId ? { parentSiteId } : {}) } },
  )
}

export async function listCashImportVendors(signal?: AbortSignal) {
  return apiRequest<Array<{ id: string; name: string; status: string }>>(
    `${BASE}/masters/vendors`,
    { signal },
  )
}

export async function createCashImportVendor(name: string) {
  return apiRequest<{ id: string; name: string; status: string }>(
    `${BASE}/masters/vendors`,
    { method: 'POST', body: { name } },
  )
}

export async function createCashImportEmployee(name: string) {
  return apiRequest<{ id: string; name: string; status: string }>(
    `${BASE}/masters/employees`,
    { method: 'POST', body: { name } },
  )
}

export async function createCashImportInvestor(name: string) {
  return apiRequest<{ id: string; name: string; status: string }>(
    `${BASE}/masters/investors`,
    { method: 'POST', body: { name } },
  )
}

export async function cancelCashEntryImportJob(jobId: string) {
  return apiRequest<CashEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/cancel`,
    { method: 'POST' },
  )
}

export async function retryCashEntryImportJob(
  jobId: string,
  mode: CashEntryImportRetryMode = 'failed_only',
) {
  return apiRequest<CashEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: 'POST', body: { mode } },
  )
}

export async function downloadCashEntryImportErrors(jobId: string) {
  return apiDownload(`${BASE}/jobs/${encodeURIComponent(jobId)}/errors/download`)
}

export async function downloadCashEntryImportLog(jobId: string) {
  return apiDownload(`${BASE}/jobs/${encodeURIComponent(jobId)}/log/download`)
}

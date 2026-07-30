import { apiDownload, apiRequest, apiUpload } from '../client'
import type {
  BillImportJobDto,
  BillImportRetryMode,
  BillImportRowDto,
  ListBillImportJobsParams,
  ListBillImportRowsParams,
  ResolveAgencyMappings,
  UnresolvedAgenciesResponse,
} from '../billImportTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

const BASE = '/imports/bills'

export async function uploadBillImport(
  file: File,
  options: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<BillImportJobDto> {
  const formData = new FormData()
  formData.append('file', file)
  return apiUpload<BillImportJobDto>(`${BASE}/upload`, formData, {
    onProgress: options.onProgress,
    signal: options.signal,
  })
}

export async function listBillImportJobs(
  params?: ListBillImportJobsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<BillImportJobDto>>(
    `${BASE}/jobs${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getBillImportJob(jobId: string, signal?: AbortSignal) {
  return apiRequest<BillImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}`,
    { signal },
  )
}

export async function listBillImportRows(
  jobId: string,
  params?: ListBillImportRowsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<BillImportRowDto>>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/rows${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getUnresolvedAgencies(jobId: string, signal?: AbortSignal) {
  return apiRequest<UnresolvedAgenciesResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/unresolved-masters`,
    { signal },
  )
}

export async function resolveAgencies(jobId: string, mappings: ResolveAgencyMappings) {
  return apiRequest<UnresolvedAgenciesResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resolve-masters`,
    { method: 'POST', body: mappings },
  )
}

export async function resumeBillImportJob(jobId: string) {
  return apiRequest<BillImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resume`,
    { method: 'POST' },
  )
}

export async function createBillImportVendor(name: string) {
  return apiRequest<{ id: string; name: string; status: string }>(
    `${BASE}/masters/vendors`,
    { method: 'POST', body: { name } },
  )
}

export async function listBillImportVendors(signal?: AbortSignal) {
  return apiRequest<Array<{ id: string; name: string; status: string }>>(
    `${BASE}/masters/vendors`,
    { signal },
  )
}

export async function listBillImportSites(signal?: AbortSignal) {
  return apiRequest<Array<{ id: string; name: string; status: string }>>(
    `${BASE}/masters/sites`,
    { signal },
  )
}

export async function createBillImportSite(name: string) {
  return apiRequest<{ id: string; name: string; status: string }>(
    `${BASE}/masters/sites`,
    { method: 'POST', body: { name } },
  )
}

export async function createBillImportAgency(name: string, _districtId?: string) {
  return createBillImportVendor(name)
}

export async function cancelBillImportJob(jobId: string) {
  return apiRequest<BillImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/cancel`,
    { method: 'POST' },
  )
}

export async function retryBillImportJob(
  jobId: string,
  mode: BillImportRetryMode = 'failed_only',
) {
  return apiRequest<BillImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: 'POST', body: { mode } },
  )
}

export async function downloadBillImportLog(jobId: string) {
  return apiDownload(`${BASE}/jobs/${encodeURIComponent(jobId)}/log/download`)
}

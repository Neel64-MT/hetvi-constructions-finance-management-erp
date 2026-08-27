import { apiDownload, apiRequest, apiUpload } from '../client'
import type {
  BankEntryImportJobDto,
  BankEntryImportRetryMode,
  BankEntryImportRowDto,
  ListBankEntryImportJobsParams,
  ListBankEntryImportRowsParams,
  ResolveBankMapping,
  ResolveCategoryMapping,
  ResolveSubCategoryMapping,
  UnresolvedBanksResponse,
  UnresolvedCategoryAlias,
  UnresolvedSubCategoryAlias,
  UnresolvedVendorAlias,
} from '../bankEntryImportTypes'
import { buildQuery } from '../listParams'
import type { Paginated } from '../types'

const BASE = '/imports/bank-entries'

/** Upload Sheet1 Bank Payment Register — file only (banks from Bank Type column). */
export async function uploadBankEntryImport(
  file: File,
  options: { onProgress?: (pct: number) => void; signal?: AbortSignal } = {},
): Promise<BankEntryImportJobDto> {
  const formData = new FormData()
  formData.append('file', file)
  return apiUpload<BankEntryImportJobDto>(`${BASE}/upload`, formData, {
    onProgress: options.onProgress,
    signal: options.signal,
  })
}

export async function listBankEntryImportJobs(
  params?: ListBankEntryImportJobsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<BankEntryImportJobDto>>(
    `${BASE}/jobs${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getBankEntryImportJob(jobId: string, signal?: AbortSignal) {
  return apiRequest<BankEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}`,
    { signal },
  )
}

export async function listBankEntryImportRows(
  jobId: string,
  params?: ListBankEntryImportRowsParams,
  signal?: AbortSignal,
) {
  return apiRequest<Paginated<BankEntryImportRowDto>>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/rows${buildQuery({
      page: params?.page ?? 1,
      limit: params?.limit ?? 20,
      status: params?.status,
    })}`,
    { signal },
  )
}

export async function getUnresolvedBanks(jobId: string, signal?: AbortSignal) {
  return apiRequest<UnresolvedBanksResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/unresolved-banks`,
    { signal },
  )
}

export async function getUnresolvedVendors(jobId: string, signal?: AbortSignal) {
  return apiRequest<{
    jobId: string
    status: string
    unresolvedVendors: UnresolvedVendorAlias[]
    unresolvedSecondarySites?: UnresolvedVendorAlias[]
    unresolvedInvestors?: UnresolvedVendorAlias[]
  }>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/unresolved-vendors`,
    { signal },
  )
}

export async function resolveVendors(
  jobId: string,
  payload: {
    mappings?: Array<{ alias: string; vendorId: string }>
    secondarySiteMappings?: Array<{ alias: string; secondarySiteId: string }>
    investorMappings?: Array<{ alias: string; investorId: string }>
  },
) {
  return apiRequest<{
    jobId: string
    status: string
    unresolvedVendors: UnresolvedVendorAlias[]
    unresolvedSecondarySites?: UnresolvedVendorAlias[]
    unresolvedInvestors?: UnresolvedVendorAlias[]
  }>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resolve-vendors`,
    {
      method: 'POST',
      body: {
        mappings: payload.mappings ?? [],
        secondarySiteMappings: payload.secondarySiteMappings ?? [],
        investorMappings: payload.investorMappings ?? [],
      },
    },
  )
}

export async function getUnresolvedCategories(jobId: string, signal?: AbortSignal) {
  return apiRequest<{
    jobId: string
    status: string
    unresolvedCategories: UnresolvedCategoryAlias[]
    unresolvedSubCategories: UnresolvedSubCategoryAlias[]
  }>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/unresolved-categories`,
    { signal },
  )
}

export async function resolveCategories(
  jobId: string,
  payload: {
    categoryMappings: ResolveCategoryMapping[]
    subCategoryMappings: ResolveSubCategoryMapping[]
  },
) {
  return apiRequest<{
    jobId: string
    status: string
    unresolvedCategories: UnresolvedCategoryAlias[]
    unresolvedSubCategories: UnresolvedSubCategoryAlias[]
  }>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resolve-categories`,
    { method: 'POST', body: payload },
  )
}

export async function resolveBanks(jobId: string, mappings: ResolveBankMapping[]) {
  return apiRequest<UnresolvedBanksResponse>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resolve-banks`,
    { method: 'POST', body: { mappings } },
  )
}

export async function resumeBankEntryImportJob(jobId: string) {
  return apiRequest<BankEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/resume`,
    { method: 'POST' },
  )
}

export async function cancelBankEntryImportJob(jobId: string) {
  return apiRequest<BankEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/cancel`,
    { method: 'POST' },
  )
}

export async function retryBankEntryImportJob(
  jobId: string,
  mode: BankEntryImportRetryMode = 'failed_only',
) {
  return apiRequest<BankEntryImportJobDto>(
    `${BASE}/jobs/${encodeURIComponent(jobId)}/retry`,
    { method: 'POST', body: { mode } },
  )
}

export async function downloadBankEntryImportErrors(jobId: string) {
  return apiDownload(`${BASE}/jobs/${encodeURIComponent(jobId)}/errors/download`)
}

export async function downloadBankEntryImportLog(jobId: string) {
  return apiDownload(`${BASE}/jobs/${encodeURIComponent(jobId)}/log/download`)
}

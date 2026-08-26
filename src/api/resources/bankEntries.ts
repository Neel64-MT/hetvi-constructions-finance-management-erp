import { apiRequest } from '../client'
import type { FinanceCsvExportDto } from '../commonTypes'
import { buildQuery } from '../listParams'
import type {
  CreateBankEntryBody,
  FinanceListParams,
  FinanceListResult,
  LedgerEntryDto,
  UpdateBankEntryBody,
} from '../financeTypes'

function listQuery(params?: FinanceListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    bankId: params?.bankId,
    flowType: params?.flowType,
    entryType: params?.entryType,
    categoryId: params?.categoryId,
    subCategoryId: params?.subCategoryId,
    agencyId: params?.agencyId,
    districtId: params?.districtId,
    vendorId: params?.vendorId,
    siteId: params?.siteId,
    refSiteId: params?.refSiteId,
    entryClass: params?.entryClass,
    capexOpex: params?.capexOpex,
    sortBy: params?.sortBy ?? 'createdAt',
    sortOrder: params?.sortOrder ?? 'desc',
    export: params?.export,
  })
}

export async function listBankEntries(
  params?: FinanceListParams,
  signal?: AbortSignal,
): Promise<FinanceListResult> {
  return apiRequest<FinanceListResult>(`/bank-entries${listQuery(params)}`, { signal })
}

export async function exportBankEntriesCsv(params?: Omit<FinanceListParams, 'export' | 'page' | 'limit'>) {
  return apiRequest<FinanceCsvExportDto>(`/bank-entries${listQuery({ ...params, export: 'csv' })}`)
}

export async function getBankEntry(id: string): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>(`/bank-entries/${id}`)
}

export async function createBankEntry(body: CreateBankEntryBody): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>('/bank-entries', { method: 'POST', body })
}

export async function updateBankEntry(id: string, body: UpdateBankEntryBody): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>(`/bank-entries/${id}`, { method: 'PATCH', body })
}

export async function deleteBankEntry(id: string): Promise<void> {
  await apiRequest<null>(`/bank-entries/${id}`, { method: 'DELETE' })
}

export interface BulkDeleteBankEntriesBody {
  ids: string[]
}

export interface BulkDeleteBankEntriesResult {
  deleted: number
  failed: { id: string; message: string }[]
}

export async function deleteBankEntriesBulk(
  body: BulkDeleteBankEntriesBody,
): Promise<BulkDeleteBankEntriesResult> {
  return apiRequest<BulkDeleteBankEntriesResult>('/bank-entries/bulk-delete', {
    method: 'POST',
    body,
  })
}

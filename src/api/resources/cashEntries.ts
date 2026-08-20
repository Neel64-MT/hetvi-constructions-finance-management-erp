import { apiRequest } from '../client'
import type { FinanceCsvExportDto } from '../commonTypes'
import { buildQuery } from '../listParams'
import type {
  CreateCashEntryBody,
  FinanceListParams,
  FinanceListResult,
  LedgerEntryDto,
  UpdateCashEntryBody,
} from '../financeTypes'

function listQuery(params?: FinanceListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    flowType: params?.flowType,
    entryType: params?.entryType,
    categoryId: params?.categoryId,
    subCategoryId: params?.subCategoryId,
    agencyId: params?.agencyId,
    districtId: params?.districtId,
    entryClass: params?.entryClass,
    sortBy: params?.sortBy ?? 'createdAt',
    sortOrder: params?.sortOrder ?? 'desc',
    export: params?.export,
  })
}

export async function listCashEntries(
  params?: FinanceListParams,
  signal?: AbortSignal,
): Promise<FinanceListResult> {
  return apiRequest<FinanceListResult>(`/cash-entries${listQuery(params)}`, { signal })
}

export async function exportCashEntriesCsv(params?: Omit<FinanceListParams, 'export' | 'page' | 'limit'>) {
  return apiRequest<FinanceCsvExportDto>(`/cash-entries${listQuery({ ...params, export: 'csv' })}`)
}

export async function getCashEntry(id: string): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>(`/cash-entries/${id}`)
}

export async function createCashEntry(body: CreateCashEntryBody): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>('/cash-entries', { method: 'POST', body })
}

export async function updateCashEntry(id: string, body: UpdateCashEntryBody): Promise<LedgerEntryDto> {
  return apiRequest<LedgerEntryDto>(`/cash-entries/${id}`, { method: 'PATCH', body })
}

export async function deleteCashEntry(id: string): Promise<void> {
  await apiRequest<null>(`/cash-entries/${id}`, { method: 'DELETE' })
}

export interface BulkDeleteCashEntriesBody {
  ids: string[]
}

export interface BulkDeleteCashEntriesResult {
  deleted: number
  failed: { id: string; message: string }[]
}

export async function deleteCashEntriesBulk(
  body: BulkDeleteCashEntriesBody,
): Promise<BulkDeleteCashEntriesResult> {
  return apiRequest<BulkDeleteCashEntriesResult>('/cash-entries/bulk-delete', {
    method: 'POST',
    body,
  })
}

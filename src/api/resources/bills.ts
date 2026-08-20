import { apiRequest } from '../client'
import { buildQuery } from '../listParams'
import type {
  BillDto,
  BillListParams,
  BillListResult,
  BillReportByAgencyResult,
  BillReportFilterParams,
  BillReportSummary,
  BillSettlementDto,
  BulkDeleteBillsBody,
  BulkDeleteBillsResult,
  CreateBillBody,
  CreateSettlementBody,
  SettlementMutationResult,
  UpdateBillBody,
  UpdateSettlementBody,
} from '../billTypes'

function listQuery(params?: BillListParams) {
  return buildQuery({
    page: params?.page ?? 1,
    limit: params?.limit ?? 20,
    search: params?.search,
    direction: params?.direction,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    agencyId: params?.agencyId,
    districtId: params?.districtId,
    siteName: params?.siteName,
    billKind: params?.billKind,
    status: params?.status,
    sortBy: params?.sortBy ?? 'createdAt',
    sortOrder: params?.sortOrder ?? 'desc',
  })
}

function reportQuery(params?: BillReportFilterParams) {
  return buildQuery({
    direction: params?.direction,
    fromDate: params?.fromDate,
    toDate: params?.toDate,
    agencyId: params?.agencyId,
    districtId: params?.districtId,
    siteName: params?.siteName,
  })
}

export async function listBills(params?: BillListParams, signal?: AbortSignal): Promise<BillListResult> {
  return apiRequest<BillListResult>(`/bills${listQuery(params)}`, { signal })
}

export async function getBill(id: string): Promise<BillDto> {
  return apiRequest<BillDto>(`/bills/${id}`)
}

export async function createBill(body: CreateBillBody): Promise<BillDto> {
  return apiRequest<BillDto>('/bills', { method: 'POST', body })
}

export async function updateBill(id: string, body: UpdateBillBody): Promise<BillDto> {
  return apiRequest<BillDto>(`/bills/${id}`, { method: 'PATCH', body })
}

export async function deleteBill(id: string): Promise<void> {
  await apiRequest<null>(`/bills/${id}`, { method: 'DELETE' })
}

async function postBillsBulkDelete(body: BulkDeleteBillsBody): Promise<BulkDeleteBillsResult> {
  return apiRequest<BulkDeleteBillsResult>('/bills/bulk-delete', { method: 'POST', body })
}

async function mergeBulkResults(
  chunks: BulkDeleteBillsBody[],
): Promise<BulkDeleteBillsResult> {
  let deleted = 0
  const failed: BulkDeleteBillsResult['failed'] = []
  for (const chunk of chunks) {
    const result = await postBillsBulkDelete(chunk)
    deleted += result.deleted
    failed.push(...result.failed)
  }
  return { deleted, failed }
}

export async function deleteBillsBulk(body: BulkDeleteBillsBody): Promise<BulkDeleteBillsResult> {
  if (body.ids && body.ids.length > 200) {
    const chunks: BulkDeleteBillsBody[] = []
    for (let i = 0; i < body.ids.length; i += 200) {
      chunks.push({ ids: body.ids.slice(i, i + 200) })
    }
    return mergeBulkResults(chunks)
  }
  if (body.agencyIds && body.agencyIds.length > 50) {
    const { agencyIds, ...rest } = body
    const chunks: BulkDeleteBillsBody[] = []
    for (let i = 0; i < agencyIds.length; i += 50) {
      chunks.push({ ...rest, agencyIds: agencyIds.slice(i, i + 50) })
    }
    return mergeBulkResults(chunks)
  }
  return postBillsBulkDelete(body)
}

export async function listSettlements(billId: string): Promise<BillSettlementDto[]> {
  return apiRequest<BillSettlementDto[]>(`/bills/${billId}/settlements`)
}

export async function createSettlement(
  billId: string,
  body: CreateSettlementBody,
): Promise<SettlementMutationResult> {
  return apiRequest<SettlementMutationResult>(`/bills/${billId}/settlements`, {
    method: 'POST',
    body,
  })
}

export async function updateSettlement(
  billId: string,
  settlementId: string,
  body: UpdateSettlementBody,
): Promise<SettlementMutationResult> {
  return apiRequest<SettlementMutationResult>(
    `/bills/${billId}/settlements/${settlementId}`,
    { method: 'PATCH', body },
  )
}

export async function deleteSettlement(billId: string, settlementId: string): Promise<void> {
  await apiRequest<null>(`/bills/${billId}/settlements/${settlementId}`, {
    method: 'DELETE',
  })
}

/** List KPI totals — not a reports UI; reuses backend summary for the current filters. */
export async function getBillReportSummary(
  params?: BillReportFilterParams,
  signal?: AbortSignal,
): Promise<BillReportSummary> {
  return apiRequest<BillReportSummary>(`/bills/reports/summary${reportQuery(params)}`, { signal })
}

export async function getBillReportByAgency(
  params?: BillReportFilterParams,
  signal?: AbortSignal,
): Promise<BillReportByAgencyResult> {
  return apiRequest<BillReportByAgencyResult>(`/bills/reports/by-agency${reportQuery(params)}`, { signal })
}

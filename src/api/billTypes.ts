import type { Paginated } from './types'
import type { BillDirection, BillKind, BillStatus, CommissionBase, SettlementMode } from '../types'

export interface BillSettlementDto {
  id: string
  billId: string
  date: string
  title: string
  amount: number
  mode: SettlementMode
  bankId?: string | null
  bankName?: string
  notes?: string
  linkedCashEntryId?: string | null
  linkedBankEntryId?: string | null
  createdAt: string
  updatedAt: string
}

export interface BillDto {
  id: string
  direction: BillDirection
  date: string
  billNumber: string
  reference?: string
  agencyId?: string | null
  agencyName?: string
  districtId?: string | null
  districtName?: string
  siteName?: string | null
  itemName?: string | null
  netAmount: number
  gstPercent: number
  gstAmount: number
  totalAmount: number
  commissionPercent: number
  commissionAmount: number
  commissionBase: CommissionBase
  tdsPercent: number
  tdsAmount: number
  billKind: BillKind
  initialDueAmount: number
  remainingAmount: number
  paidAmount: number
  outstandingAmount: number
  status: BillStatus
  refundApply: boolean
  notes?: string
  settlements?: BillSettlementDto[]
  createdAt: string
  updatedAt: string
}

export type BillListResult = Paginated<BillDto>

export interface BillListParams {
  page?: number
  limit?: number
  search?: string
  direction?: BillDirection
  fromDate?: string
  toDate?: string
  agencyId?: string
  districtId?: string
  siteName?: string
  billKind?: BillKind
  status?: BillStatus
  sortBy?: 'createdAt' | 'date' | 'billNumber' | 'netAmount' | 'remainingAmount'
  sortOrder?: 'asc' | 'desc'
}

export interface CreateBillBody {
  direction?: BillDirection
  date: string
  billNumber: string
  reference?: string
  agencyId?: string | null
  districtId?: string | null
  siteName?: string | null
  itemName?: string | null
  netAmount: number
  gstPercent?: number
  commissionPercent?: number
  commissionBase?: CommissionBase
  tdsPercent?: number
  billKind: BillKind
  refundApply?: boolean
  notes?: string | null
  gstAmount?: number
  totalAmount?: number
  commissionAmount?: number
  tdsAmount?: number
  initialDueAmount?: number
}

export type UpdateBillBody = Partial<CreateBillBody>

export interface CreateSettlementBody {
  date: string
  title?: string
  amount: number
  mode: SettlementMode
  bankId?: string | null
  notes?: string | null
}

export type UpdateSettlementBody = CreateSettlementBody

export interface SettlementMutationResult {
  settlement: BillSettlementDto
  bill: BillDto
}

export interface BillReportSummary {
  direction: BillDirection
  count: number
  totalBillAmount: number
  totalCommissionPaid: number
  netReceivable: number
  totalSettled: number
  pending: number
  outstandingAmount: number
}

export interface BillReportFilterParams {
  direction?: BillDirection
  fromDate?: string
  toDate?: string
  agencyId?: string
  districtId?: string
  siteName?: string
}

export interface AgencyBillGroup {
  agencyId: string | null
  agencyName: string | null
  siteName?: string | null
  siteNames?: string[]
  count: number
  netAmount: number
  totalAmount: number
  commissionAmount: number
  initialDueAmount: number
  remainingAmount: number
  settledAmount: number
}

export interface BillReportByAgencyResult {
  items: AgencyBillGroup[]
  grandTotal: Omit<AgencyBillGroup, 'agencyId' | 'agencyName'>
}

export interface BulkDeleteBillsBody {
  ids?: string[]
  agencyIds?: string[]
  direction?: BillDirection
  fromDate?: string
  toDate?: string
  siteName?: string
}

export interface BulkDeleteBillsResult {
  deleted: number
  failed: { id: string; message: string }[]
}

import type { Paginated } from './types'
import type { BillDirection, BillKind, BillStatus, SettlementMode } from '../types'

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
  tdsPercent: number
  tdsAmount: number
  billKind: BillKind
  initialDueAmount: number
  remainingAmount: number
  paidAmount: number
  outstandingAmount: number
  status: BillStatus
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
  billKind?: BillKind
  status?: BillStatus
  sortBy?: 'date' | 'createdAt' | 'billNumber' | 'netAmount' | 'remainingAmount'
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
  tdsPercent?: number
  billKind: BillKind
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
}

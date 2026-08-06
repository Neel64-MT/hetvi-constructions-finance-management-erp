import type {
  BillDto,
  BillSettlementDto,
  CreateBillBody,
  CreateSettlementBody,
  UpdateBillBody,
  UpdateSettlementBody,
} from '../api/billTypes'
import { computeBill } from './calc'
import type { Bill, BillDirection, BillKind, BillSettlement, CommissionBase, SettlementMode } from '../types'

/** Form shape for API-mode bill create/edit (party = agencyId via vendorId field). */
export interface ApiBillForm {
  direction: BillDirection
  date: string
  billNumber: string
  reference?: string
  /** Holds agencyId in API mode (maps to backend agencyId). */
  vendorId?: string | null
  /** Sites master id for dropdown; API receives siteName. */
  siteId?: string | null
  siteName?: string
  /** Items master id for dropdown; API receives itemName. */
  itemId?: string | null
  itemName?: string
  netAmount: number
  gstPercent: number
  commissionPercent: number
  commissionBase: CommissionBase
  tdsPercent: number
  billKind: BillKind
  refundApply: boolean
  notes?: string
}

export interface ApiSettlementForm {
  date: string
  title: string
  amount: number
  mode: SettlementMode
  bankId: string | null
  notes: string
}

/** Bill row usable by list/detail UI, with API display fields. */
export type BillRow = Bill & {
  agencyId?: string | null
  agencyName?: string
  districtId?: string | null
  districtName?: string
  siteName?: string | null
  itemName?: string | null
  paidAmount?: number
  outstandingAmount?: number
}

export type SettlementRow = BillSettlement & {
  bankName?: string
}

export function dtoToBillRow(dto: BillDto): BillRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    direction: dto.direction,
    date: dto.date,
    billNumber: dto.billNumber,
    reference: dto.reference,
    vendorId: dto.agencyId ?? null,
    siteId: null,
    itemId: null,
    agencyId: dto.agencyId ?? null,
    agencyName: dto.agencyName,
    districtId: dto.districtId ?? null,
    districtName: dto.districtName,
    siteName: dto.siteName ?? null,
    itemName: dto.itemName ?? null,
    netAmount: dto.netAmount,
    gstPercent: dto.gstPercent,
    gstAmount: dto.gstAmount,
    totalAmount: dto.totalAmount,
    commissionPercent: dto.commissionPercent,
    commissionAmount: dto.commissionAmount,
    commissionBase: dto.commissionBase ?? 'total',
    tdsPercent: dto.tdsPercent,
    tdsAmount: dto.tdsAmount,
    billKind: dto.billKind,
    initialDueAmount: dto.initialDueAmount,
    remainingAmount: dto.remainingAmount,
    paidAmount: dto.paidAmount,
    outstandingAmount: dto.outstandingAmount,
    status: dto.status,
    refundApply: dto.refundApply,
    notes: dto.notes,
  }
}

export function dtoToSettlementRow(dto: BillSettlementDto): SettlementRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    billId: dto.billId,
    date: dto.date,
    title: dto.title,
    amount: dto.amount,
    mode: dto.mode,
    bankId: dto.bankId ?? null,
    bankName: dto.bankName,
    notes: dto.notes,
    linkedCashEntryId: dto.linkedCashEntryId ?? null,
    linkedBankEntryId: dto.linkedBankEntryId ?? null,
  }
}

export function billToApiForm(
  bill: BillRow,
  sites?: { id: string; name: string }[],
  items?: { id: string; name: string }[],
): ApiBillForm {
  const siteId = sites?.length
    ? resolveNamedIdByName(bill.siteName, sites)
    : (bill.siteId ?? null)
  const itemId = items?.length
    ? resolveNamedIdByName(bill.itemName, items)
    : (bill.itemId ?? null)
  return {
    direction: bill.direction,
    date: bill.date,
    billNumber: bill.billNumber,
    reference: bill.reference ?? '',
    vendorId: bill.agencyId ?? bill.vendorId ?? null,
    siteId,
    siteName: bill.siteName ?? '',
    itemId,
    itemName: bill.itemName ?? '',
    netAmount: bill.netAmount,
    gstPercent: bill.gstPercent,
    commissionPercent: bill.commissionPercent,
    commissionBase: bill.commissionBase ?? 'total',
    tdsPercent: bill.tdsPercent,
    billKind: bill.billKind,
    refundApply: bill.refundApply ?? false,
    notes: bill.notes ?? '',
  }
}

/** Match master row by name (API stores siteName / itemName only). */
export function resolveNamedIdByName(
  name: string | null | undefined,
  rows: { id: string; name: string }[],
): string | null {
  if (!name?.trim()) return null
  const needle = name.trim().toLowerCase()
  return rows.find((r) => r.name.trim().toLowerCase() === needle)?.id ?? null
}

export function resolveNameById(
  id: string | null | undefined,
  rows: { id: string; name: string }[],
): string {
  if (!id) return ''
  return rows.find((r) => r.id === id)?.name ?? ''
}

/** @deprecated Prefer resolveNamedIdByName */
export function resolveSiteIdByName(
  siteName: string | null | undefined,
  sites: { id: string; name: string }[],
): string | null {
  return resolveNamedIdByName(siteName, sites)
}

/** @deprecated Prefer resolveNameById */
export function resolveSiteNameById(
  siteId: string | null | undefined,
  sites: { id: string; name: string }[],
): string {
  return resolveNameById(siteId, sites)
}

export function apiFormToCreateBody(
  form: ApiBillForm,
  sites?: { id: string; name: string }[],
  items?: { id: string; name: string }[],
): CreateBillBody {
  const tdsPercent = form.tdsPercent ?? 0
  const commissionBase = form.commissionBase === 'net' ? 'net' : 'total'
  const math = computeBill({
    netAmount: form.netAmount,
    gstPercent: form.gstPercent,
    commissionPercent: form.commissionPercent,
    tdsPercent,
    commissionBase,
  })
  const siteName =
    form.siteName?.trim()
    || (sites ? resolveNameById(form.siteId, sites) : '')
    || null
  const itemName =
    form.itemName?.trim()
    || (items ? resolveNameById(form.itemId, items) : '')
    || null
  return {
    direction: form.direction,
    date: form.date,
    billNumber: form.billNumber.trim(),
    reference: form.reference?.trim() || undefined,
    agencyId: form.vendorId ?? null,
    siteName: siteName || null,
    itemName: itemName || null,
    netAmount: Number(form.netAmount),
    gstPercent: form.gstPercent,
    commissionPercent: form.commissionPercent,
    commissionBase,
    tdsPercent,
    billKind: form.billKind,
    refundApply: form.refundApply,
    notes: form.notes?.trim() || null,
    gstAmount: math.gstAmount,
    totalAmount: math.totalAmount,
    commissionAmount: math.commissionAmount,
    tdsAmount: math.tdsAmount,
    initialDueAmount: math.initialDueAmount,
  }
}

export function apiFormToUpdateBody(
  form: ApiBillForm,
  sites?: { id: string; name: string }[],
  items?: { id: string; name: string }[],
): UpdateBillBody {
  const body = apiFormToCreateBody(form, sites, items)
  // Date locked on edit when settlements exist — omit date so backend keeps current
  const { date: _date, direction: _direction, ...rest } = body
  return rest
}

export function settlementFormToBody(form: ApiSettlementForm): CreateSettlementBody {
  return {
    date: form.date,
    title: form.title.trim() || undefined,
    amount: Number(form.amount),
    mode: form.mode,
    bankId: form.mode === 'bank' ? form.bankId : null,
    notes: form.notes.trim() || null,
  }
}

export function settlementFormToUpdateBody(form: ApiSettlementForm): UpdateSettlementBody {
  return settlementFormToBody(form)
}

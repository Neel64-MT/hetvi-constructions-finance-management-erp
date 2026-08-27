import type {
  BankOperation,
  CashOperation,
  CreateBankEntryBody,
  CreateCashEntryBody,
  LedgerEntryDto,
  UpdateBankEntryBody,
  UpdateCashEntryBody,
} from '../api/financeTypes'
import type { BankEntry, CapexOpex, CashEntry, EntrySource, FlowType } from '../types'

/** Row used in register tables when API mode attaches server balance. */
type RefundMetadata = Pick<
  LedgerEntryDto,
  'refundedTotal' | 'remainingRefundable' | 'isFullyRefunded' | 'refundEligible'
>
export type BankEntryRow = BankEntry & {
  balanceAfter?: number
  /** Present when API returns joined site name (fallback if lookups lag). */
  siteName?: string
  subCategoryNames?: string[]
} & RefundMetadata
export type CashEntryRow = CashEntry & {
  balanceAfter?: number
  siteName?: string
  refSiteName?: string
  subCategoryNames?: string[]
} & RefundMetadata

function flowToBankOperation(flowType: FlowType): BankOperation {
  return flowType === 'income' ? 'income' : 'expense'
}

function flowToCashOperation(flowType: FlowType): CashOperation {
  return flowType === 'income' ? 'income' : 'expense'
}

function resolveSubCategoryIds(form: {
  subCategoryIds?: (string | null)[] | null
  subCategoryId?: string | null
}): string[] | undefined {
  if (form.subCategoryIds != null) {
    const ids = form.subCategoryIds.filter((id): id is string => Boolean(id))
    return ids
  }
  if (form.subCategoryId) return [form.subCategoryId]
  return undefined
}

export function bankFormToCreateBody(form: BankFormLike): CreateBankEntryBody {
  const flowType = form.flowType ?? 'expense'
  const includeCategories = flowType === 'expense'
  const subCategoryIds = resolveSubCategoryIds(form)
  return {
    operation: flowToBankOperation(flowType),
    date: form.date!,
    title: (form.title ?? '').trim() || 'Entry',
    amount: Number(form.amount),
    bankId: form.bankId!,
    ...(includeCategories
      ? {
          categoryId: form.categoryId ?? undefined,
          subCategoryIds,
        }
      : {}),
    vendorId: form.vendorId ?? undefined,
    siteId: form.siteId ?? undefined,
    reference: form.reference?.trim() || undefined,
    notes: form.notes?.trim() || undefined,
    capexOpex: (form.capexOpex ?? 'other') as CapexOpex,
    refundApply: form.refundApply ?? false,
  }
}

export function bankFormToUpdateBody(form: BankFormLike): UpdateBankEntryBody {
  const base = bankFormToCreateBody(form)
  return {
    operation: base.operation,
    date: base.date,
    title: base.title,
    amount: base.amount,
    bankId: base.bankId,
    categoryId: base.categoryId,
    subCategoryIds: base.subCategoryIds ?? [],
    vendorId: base.vendorId,
    siteId: base.siteId,
    reference: base.reference,
    notes: base.notes,
    capexOpex: base.capexOpex,
    refundApply: base.refundApply,
  }
}

export function cashFormToCreateBody(form: CashFormLike): CreateCashEntryBody {
  const flowType = form.flowType ?? 'expense'
  const includeCategories = flowType === 'expense'
  const subCategoryIds = resolveSubCategoryIds(form)
  return {
    operation: flowToCashOperation(flowType),
    date: form.date!,
    title: (form.title ?? '').trim() || 'Entry',
    amount: Number(form.amount),
    ...(includeCategories
      ? {
          categoryId: form.categoryId ?? undefined,
          subCategoryIds,
        }
      : {}),
    siteId: form.siteId ?? undefined,
    refSiteId: form.refSiteId ?? undefined,
    vendorId: form.vendorId ?? undefined,
    paymentByEmployeeId: form.paymentByEmployeeId ?? undefined,
    notes: form.notes?.trim() || undefined,
    capexOpex: (form.capexOpex ?? 'other') as CapexOpex,
    refundApply: form.refundApply ?? false,
  }
}

export function cashFormToUpdateBody(form: CashFormLike): UpdateCashEntryBody {
  const base = cashFormToCreateBody(form)
  return {
    operation: base.operation,
    date: base.date,
    title: base.title,
    amount: base.amount,
    categoryId: base.categoryId,
    subCategoryIds: base.subCategoryIds ?? [],
    siteId: base.siteId,
    refSiteId: base.refSiteId,
    vendorId: base.vendorId,
    paymentByEmployeeId: base.paymentByEmployeeId,
    notes: base.notes,
    capexOpex: base.capexOpex,
    refundApply: base.refundApply,
  }
}

export function ledgerToBankEntry(dto: LedgerEntryDto): BankEntryRow {
  const flowType: FlowType =
    dto.flowType === 'income' || dto.flowType === 'expense' ? dto.flowType : 'expense'
  const subCategoryIds =
    dto.subCategoryIds?.length
      ? dto.subCategoryIds
      : dto.subCategoryId
        ? [dto.subCategoryId]
        : []
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    date: dto.date,
    title: dto.title,
    entryType: dto.entryType,
    amount: dto.amount,
    paymentMode: 'bank',
    bankId: dto.bankId ?? null,
    capexOpex: (dto.capexOpex as CapexOpex) ?? 'other',
    flowType,
    categoryId: dto.categoryId ?? null,
    subCategoryId: subCategoryIds[0] ?? null,
    subCategoryIds,
    subCategoryNames: dto.subCategoryNames,
    vendorId: dto.vendorId ?? null,
    siteId: dto.siteId ?? null,
    siteName: dto.siteName,
    refSiteId: dto.refSiteId ?? null,
    paymentByEmployeeId: null,
    paidByEmployeeId: null,
    reference: dto.reference ?? '',
    notes: dto.notes ?? '',
    source: (dto.source as EntrySource) ?? 'manual',
    refundApply: dto.refundApply,
    billId: null,
    transferId: dto.transferId ?? null,
    refundOfEntryId: dto.refundOfEntryId ?? null,
    refundedTotal: dto.refundedTotal,
    remainingRefundable: dto.remainingRefundable,
    isFullyRefunded: dto.isFullyRefunded,
    refundEligible: dto.refundEligible,
    balanceAfter: dto.balanceAfter,
  }
}

export function ledgerToCashEntry(dto: LedgerEntryDto): CashEntryRow {
  const flowType: FlowType =
    dto.flowType === 'income' || dto.flowType === 'expense' ? dto.flowType : 'expense'
  const subCategoryIds =
    dto.subCategoryIds?.length
      ? dto.subCategoryIds
      : dto.subCategoryId
        ? [dto.subCategoryId]
        : []
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    date: dto.date,
    title: dto.title,
    entryType: dto.entryType,
    amount: dto.amount,
    flowType,
    categoryId: dto.categoryId ?? null,
    subCategoryId: subCategoryIds[0] ?? null,
    subCategoryIds,
    subCategoryNames: dto.subCategoryNames,
    vendorId: dto.vendorId ?? null,
    siteId: dto.siteId ?? null,
    siteName: dto.siteName,
    refSiteId: dto.refSiteId ?? null,
    refSiteName: dto.refSiteName,
    receiverEmployeeId: null,
    paymentByEmployeeId: dto.paymentByEmployeeId ?? null,
    capexOpex: (dto.capexOpex as CapexOpex) ?? 'other',
    notes: dto.notes ?? '',
    source: (dto.source as EntrySource) ?? 'manual',
    refundApply: dto.refundApply,
    billId: null,
    transferId: dto.transferId ?? null,
    refundOfEntryId: dto.refundOfEntryId ?? null,
    refundedTotal: dto.refundedTotal,
    remainingRefundable: dto.remainingRefundable,
    isFullyRefunded: dto.isFullyRefunded,
    refundEligible: dto.refundEligible,
    balanceAfter: dto.balanceAfter,
  }
}

/** Minimal shape for bank/cash forms */
export interface BankFormLike {
  date?: string
  title?: string
  amount?: number
  bankId?: string | null
  flowType?: FlowType
  categoryId?: string | null
  subCategoryId?: string | null
  subCategoryIds?: string[]
  vendorId?: string | null
  siteId?: string | null
  reference?: string
  notes?: string
  capexOpex?: CapexOpex
  refundApply?: boolean
}

export interface CashFormLike {
  date?: string
  title?: string
  amount?: number
  flowType?: FlowType
  categoryId?: string | null
  subCategoryId?: string | null
  subCategoryIds?: string[]
  siteId?: string | null
  refSiteId?: string | null
  vendorId?: string | null
  paymentByEmployeeId?: string | null
  notes?: string
  capexOpex?: CapexOpex
  refundApply?: boolean
}

import type {
  CreateLoanBody,
  CreateLoanRepaymentBody,
  InterestTypeDto,
  LoanDto,
  LoanPartyTypeDto,
  LoanRepaymentDto,
  LoanSourceDto,
  LoanStatusDto,
  LoanTypeDto,
  UpdateLoanBody,
  UpdateLoanRepaymentBody,
} from '../api/loanTypes'
import type { SettlementMode } from '../types'

export interface ApiLoanForm {
  loanType: LoanTypeDto
  /** UI source: bank | party. Maps to partyType on submit. */
  loanSource: LoanSourceDto | null
  /** When loanSource is party: individual | company */
  partyKind: 'individual' | 'company'
  lenderBankId: string | null
  agencyId: string | null
  vendorId: string | null
  title: string
  principalAmount: number
  interestType: InterestTypeDto
  interestRate: number
  loanDate: string
  dueDate: string
  referenceNumber: string
  notes: string
  fundingMode: SettlementMode
  fundingBankId: string | null
}

export interface ApiRepaymentForm {
  date: string
  paidAmount: number
  principalPaid: number
  interestPaid: number
  paymentMode: SettlementMode
  bankId: string | null
  referenceNumber: string
  remarks: string
}

export type LoanRow = {
  id: string
  createdAt: string
  updatedAt?: string
  loanType: LoanTypeDto
  partyType: LoanPartyTypeDto
  loanSource: LoanSourceDto
  lenderBankId?: string | null
  lenderBankName?: string
  agencyId?: string | null
  agencyName?: string
  vendorId?: string | null
  vendorName?: string
  title: string
  principalAmount: number
  interestType: InterestTypeDto
  interestRate: number
  loanDate: string
  dueDate?: string | null
  emiFrequency?: string
  status: LoanStatusDto
  referenceNumber?: string
  notes?: string
  fundingMode: SettlementMode
  fundingBankId?: string | null
  fundingBankName?: string
  totalPrincipalPaid: number
  totalInterestPaid: number
  outstandingPrincipal: number
  outstandingInterest: number
  totalOutstanding: number
  originalLoanAmount?: number
  accruedInterest?: number
  suggestedInterestDue?: number
  linkedCashEntryId?: string | null
  linkedBankEntryId?: string | null
  repayments?: LoanRepaymentRow[]
}

export type LoanRepaymentRow = {
  id: string
  createdAt: string
  updatedAt?: string
  loanId: string
  date: string
  paidAmount: number
  principalPaid: number
  interestPaid: number
  paymentMode: SettlementMode
  bankId?: string | null
  bankName?: string
  referenceNumber?: string
  remarks?: string
  runningOutstandingPrincipal: number
  runningOutstandingInterest: number
  runningTotalOutstanding: number
  linkedCashEntryId?: string | null
  linkedBankEntryId?: string | null
}

function resolvePartyType(form: ApiLoanForm): LoanPartyTypeDto {
  if (form.loanType === 'given') return form.partyKind
  if (form.loanSource === 'bank') return 'bank'
  return form.partyKind
}

export function dtoToLoanRow(dto: LoanDto): LoanRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    loanType: dto.loanType,
    partyType: dto.partyType,
    loanSource: dto.loanSource,
    lenderBankId: dto.lenderBankId ?? null,
    lenderBankName: dto.lenderBankName,
    agencyId: dto.agencyId ?? null,
    agencyName: dto.agencyName,
    vendorId: dto.vendorId ?? null,
    vendorName: dto.vendorName,
    title: dto.title,
    principalAmount: dto.principalAmount,
    interestType: dto.interestType,
    interestRate: dto.interestRate,
    loanDate: dto.loanDate,
    dueDate: dto.dueDate ?? null,
    emiFrequency: dto.emiFrequency,
    status: dto.status,
    referenceNumber: dto.referenceNumber,
    notes: dto.notes,
    fundingMode: dto.fundingMode,
    fundingBankId: dto.fundingBankId ?? null,
    fundingBankName: dto.fundingBankName,
    totalPrincipalPaid: dto.totalPrincipalPaid,
    totalInterestPaid: dto.totalInterestPaid,
    outstandingPrincipal: dto.outstandingPrincipal,
    outstandingInterest: dto.outstandingInterest,
    totalOutstanding: dto.totalOutstanding,
    originalLoanAmount: dto.originalLoanAmount,
    accruedInterest: dto.accruedInterest,
    suggestedInterestDue: dto.suggestedInterestDue,
    linkedCashEntryId: dto.linkedCashEntryId ?? null,
    linkedBankEntryId: dto.linkedBankEntryId ?? null,
    repayments: dto.repayments?.map(dtoToRepaymentRow),
  }
}

export function dtoToRepaymentRow(dto: LoanRepaymentDto): LoanRepaymentRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    loanId: dto.loanId,
    date: dto.date,
    paidAmount: dto.paidAmount,
    principalPaid: dto.principalPaid,
    interestPaid: dto.interestPaid,
    paymentMode: dto.paymentMode,
    bankId: dto.bankId ?? null,
    bankName: dto.bankName,
    referenceNumber: dto.referenceNumber,
    remarks: dto.remarks,
    runningOutstandingPrincipal: dto.runningOutstandingPrincipal,
    runningOutstandingInterest: dto.runningOutstandingInterest,
    runningTotalOutstanding: dto.runningTotalOutstanding,
    linkedCashEntryId: dto.linkedCashEntryId ?? null,
    linkedBankEntryId: dto.linkedBankEntryId ?? null,
  }
}

export function loanToApiForm(row: LoanRow): ApiLoanForm {
  const partyKind =
    row.partyType === 'individual' || row.partyType === 'company' ? row.partyType : 'company'
  return {
    loanType: row.loanType,
    loanSource: row.loanType === 'taken' ? row.loanSource : null,
    partyKind,
    lenderBankId: row.lenderBankId ?? null,
    agencyId: row.partyType === 'company' ? (row.agencyId ?? null) : null,
    vendorId: row.partyType === 'individual' ? (row.vendorId ?? null) : null,
    title: row.title,
    principalAmount: row.principalAmount,
    interestType: row.interestType,
    interestRate: row.interestRate,
    loanDate: row.loanDate,
    dueDate: row.dueDate ?? '',
    referenceNumber: row.referenceNumber ?? '',
    notes: row.notes ?? '',
    fundingMode: row.fundingMode,
    fundingBankId: row.fundingBankId ?? null,
  }
}

export function loanFormToCreateBody(form: ApiLoanForm): CreateLoanBody {
  const partyType = resolvePartyType(form)
  const fundingMode: SettlementMode =
    form.loanType === 'taken' && form.loanSource === 'bank' ? 'bank' : form.fundingMode

  return {
    loanType: form.loanType,
    partyType,
    lenderBankId: partyType === 'bank' ? form.lenderBankId || null : null,
    agencyId: partyType === 'company' ? form.agencyId || null : null,
    vendorId: partyType === 'individual' ? form.vendorId || null : null,
    title: form.title.trim(),
    principalAmount: Number(form.principalAmount),
    interestType: form.interestType,
    interestRate: Number(form.interestRate) || 0,
    loanDate: form.loanDate,
    dueDate: form.dueDate.trim() || null,
    emiFrequency: 'none',
    referenceNumber: form.referenceNumber.trim() || null,
    notes: form.notes.trim() || null,
    fundingMode,
    fundingBankId: fundingMode === 'bank' ? form.fundingBankId || null : null,
  }
}

export function loanFormToUpdateBody(form: ApiLoanForm): UpdateLoanBody {
  return loanFormToCreateBody(form)
}

export function repaymentFormToBody(form: ApiRepaymentForm): CreateLoanRepaymentBody {
  return {
    date: form.date,
    paidAmount: Number(form.paidAmount),
    principalPaid: Number(form.principalPaid),
    interestPaid: Number(form.interestPaid),
    paymentMode: form.paymentMode,
    bankId: form.paymentMode === 'bank' ? form.bankId : null,
    referenceNumber: form.referenceNumber.trim() || null,
    remarks: form.remarks.trim() || null,
  }
}

export function repaymentFormToUpdateBody(form: ApiRepaymentForm): UpdateLoanRepaymentBody {
  return repaymentFormToBody(form)
}

export function repaymentToApiForm(row: LoanRepaymentRow): ApiRepaymentForm {
  return {
    date: row.date,
    paidAmount: row.paidAmount,
    principalPaid: row.principalPaid,
    interestPaid: row.interestPaid,
    paymentMode: row.paymentMode,
    bankId: row.bankId ?? null,
    referenceNumber: row.referenceNumber ?? '',
    remarks: row.remarks ?? '',
  }
}

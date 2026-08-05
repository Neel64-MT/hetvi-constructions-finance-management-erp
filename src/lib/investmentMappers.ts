import type {
  CreateInvestmentBody,
  CreateInvestmentTransactionBody,
  CreateInvestorBody,
  InvestmentDto,
  InvestmentTransactionDto,
  InvestorDto,
  UpdateInvestmentBody,
  UpdateInvestmentTransactionBody,
  UpdateInvestorBody,
} from '../api/investmentTypes'
import type {
  Investment,
  InvestmentTransaction,
  Investor,
  SettlementMode,
  Status,
} from '../types'

export interface ApiInvestorForm {
  name: string
  phone: string
  email: string
  status?: Status
}

export interface ApiInvestmentForm {
  investorId: string | null
  investmentAmount: number
  tentativeDealPercent: number
  fundingMode: SettlementMode
  bankId: string | null
  notes: string
  date: string
}

export interface ApiPaymentForm {
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId: string | null
  remarks: string
}

export type InvestorRow = Investor & {
  address?: string
  updatedAt?: string
}

export type InvestmentRow = Investment & {
  investorName?: string
  investorPhone?: string
  investorEmail?: string
  bankName?: string
  endDate?: string | null
  expectedReturn?: number
  currentReturn?: number
  updatedAt?: string
}

export type TransactionRow = InvestmentTransaction & {
  bankName?: string
  referenceNumber?: string
  updatedAt?: string
}

function digitsOnly(s: string): string {
  return s.replace(/\D/g, '')
}

export function dtoToInvestorRow(dto: InvestorDto): InvestorRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    name: dto.name,
    phone: dto.phone,
    email: dto.email,
    address: dto.address,
    status: dto.status,
    updatedAt: dto.updatedAt,
  }
}

export function dtoToInvestmentRow(dto: InvestmentDto): InvestmentRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    investorId: dto.investorId,
    investorName: dto.investorName,
    investorPhone: dto.investorPhone,
    investorEmail: dto.investorEmail,
    investmentAmount: dto.investmentAmount,
    tentativeDealPercent: dto.tentativeDealPercent,
    givenAmount: dto.givenAmount,
    pendingAmount: dto.pendingAmount,
    profitAmount: dto.profitAmount,
    profitPercent: dto.profitPercent,
    status: dto.status,
    fundingMode: dto.fundingMode,
    bankId: dto.bankId ?? null,
    bankName: dto.bankName,
    notes: dto.notes,
    date: dto.date,
    endDate: dto.endDate ?? null,
    expectedReturn: dto.expectedReturn,
    currentReturn: dto.currentReturn,
    updatedAt: dto.updatedAt,
  }
}

export function dtoToTransactionRow(dto: InvestmentTransactionDto): TransactionRow {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    investmentId: dto.investmentId,
    date: dto.date,
    amount: dto.amount,
    paymentMode: dto.paymentMode,
    bankId: dto.bankId ?? null,
    bankName: dto.bankName,
    referenceNumber: dto.referenceNumber,
    remarks: dto.remarks,
    runningGivenAmount: dto.runningGivenAmount,
    runningPendingAmount: dto.runningPendingAmount,
    runningProfitAmount: dto.runningProfitAmount,
    linkedCashEntryId: dto.linkedCashEntryId ?? null,
    linkedBankEntryId: dto.linkedBankEntryId ?? null,
    updatedAt: dto.updatedAt,
  }
}

export function investorToApiForm(row: InvestorRow): ApiInvestorForm {
  return {
    name: row.name,
    phone: row.phone,
    email: row.email ?? '',
    status: row.status,
  }
}

export function investmentToApiForm(row: InvestmentRow): ApiInvestmentForm {
  return {
    investorId: row.investorId,
    investmentAmount: row.investmentAmount,
    tentativeDealPercent: row.tentativeDealPercent,
    fundingMode: row.fundingMode ?? 'cash',
    bankId: row.bankId ?? null,
    notes: row.notes ?? '',
    date: row.date,
  }
}

export function investorFormToCreateBody(form: ApiInvestorForm): CreateInvestorBody {
  return {
    name: form.name.trim(),
    phone: digitsOnly(form.phone) || form.phone.trim(),
    email: form.email.trim() || null,
    status: form.status ?? 'active',
  }
}

export function investorFormToUpdateBody(form: ApiInvestorForm): UpdateInvestorBody {
  return investorFormToCreateBody(form)
}

export function investmentFormToCreateBody(form: ApiInvestmentForm): CreateInvestmentBody {
  return {
    investorId: form.investorId!,
    investmentAmount: Number(form.investmentAmount),
    tentativeDealPercent: Number(form.tentativeDealPercent) || 0,
    fundingMode: form.fundingMode,
    bankId: form.fundingMode === 'bank' ? form.bankId : null,
    notes: form.notes.trim() || null,
    date: form.date,
  }
}

export function investmentFormToUpdateBody(form: ApiInvestmentForm): UpdateInvestmentBody {
  const body = investmentFormToCreateBody(form)
  // Date locked on edit in UI — omit so backend keeps current
  const { date: _date, ...rest } = body
  return rest
}

export function paymentFormToBody(form: ApiPaymentForm): CreateInvestmentTransactionBody {
  return {
    date: form.date,
    amount: Number(form.amount),
    paymentMode: form.paymentMode,
    bankId: form.paymentMode === 'bank' ? form.bankId : null,
    remarks: form.remarks.trim() || null,
  }
}

export function paymentFormToUpdateBody(form: ApiPaymentForm): UpdateInvestmentTransactionBody {
  return paymentFormToBody(form)
}

import type { Paginated } from './types'
import type { SettlementMode } from '../types'

export type LoanTypeDto = 'taken' | 'given'
export type LoanPartyTypeDto = 'bank' | 'individual' | 'company'
export type LoanSourceDto = 'bank' | 'party'
export type InterestTypeDto = 'none' | 'simple' | 'compound'
export type EmiFrequencyDto = 'none' | 'monthly' | 'quarterly' | 'yearly'
export type LoanStatusDto = 'active' | 'closed' | 'cancelled'

export interface LoanRepaymentDto {
  id: string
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
  createdAt: string
  updatedAt: string
}

export interface LoanDto {
  id: string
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
  emiFrequency: EmiFrequencyDto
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
  repayments?: LoanRepaymentDto[]
  createdAt: string
  updatedAt: string
}

export type LoanListResult = Paginated<LoanDto>

export interface LoanListParams {
  page?: number
  limit?: number
  search?: string
  loanType?: LoanTypeDto
  partyType?: LoanPartyTypeDto
  agencyId?: string
  vendorId?: string
  lenderBankId?: string
  status?: LoanStatusDto
  fromDate?: string
  toDate?: string
  sortBy?:
    | 'loanDate'
    | 'createdAt'
    | 'principalAmount'
    | 'outstandingPrincipal'
    | 'totalOutstanding'
    | 'status'
    | 'title'
  sortOrder?: 'asc' | 'desc'
}

export interface CreateLoanBody {
  loanType: LoanTypeDto
  partyType: LoanPartyTypeDto
  lenderBankId?: string | null
  agencyId?: string | null
  vendorId?: string | null
  title: string
  principalAmount: number
  interestType?: InterestTypeDto
  interestRate?: number
  loanDate: string
  dueDate?: string | null
  emiFrequency?: EmiFrequencyDto
  referenceNumber?: string | null
  notes?: string | null
  fundingMode: SettlementMode
  fundingBankId?: string | null
}

export type UpdateLoanBody = Partial<CreateLoanBody> & {
  status?: LoanStatusDto
}

export interface CreateLoanRepaymentBody {
  date: string
  paidAmount: number
  principalPaid: number
  interestPaid: number
  paymentMode: SettlementMode
  bankId?: string | null
  referenceNumber?: string | null
  remarks?: string | null
}

export type UpdateLoanRepaymentBody = CreateLoanRepaymentBody

export interface LoanRepaymentMutationResult {
  repayment: LoanRepaymentDto
  loan: LoanDto
}

export interface LoanRepaymentDeleteResult {
  loan: LoanDto
}

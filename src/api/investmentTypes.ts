import type { Paginated } from './types'
import type { InvestmentStatus, SettlementMode, Status } from '../types'

export interface InvestorDto {
  id: string
  name: string
  phone: string
  email?: string
  address?: string
  status: Status
  createdAt: string
  updatedAt: string
}

export type InvestorListResult = Paginated<InvestorDto>

export interface InvestorListParams {
  page?: number
  limit?: number
  search?: string
  status?: Status
  sortBy?: 'name' | 'createdAt' | 'phone' | 'status'
  sortOrder?: 'asc' | 'desc'
}

export interface CreateInvestorBody {
  name: string
  phone: string
  email?: string | null
  address?: string | null
  status?: Status
}

export type UpdateInvestorBody = Partial<CreateInvestorBody>

export interface InvestmentTransactionDto {
  id: string
  investmentId: string
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId?: string | null
  bankName?: string
  referenceNumber?: string
  remarks?: string
  runningGivenAmount: number
  runningPendingAmount: number
  runningProfitAmount: number
  linkedCashEntryId?: string | null
  linkedBankEntryId?: string | null
  createdAt: string
  updatedAt: string
}

export interface InvestmentDto {
  id: string
  investorId: string
  investorName?: string
  investorPhone?: string
  investorEmail?: string
  investmentAmount: number
  tentativeDealPercent: number
  givenAmount: number
  pendingAmount: number
  profitAmount: number
  profitPercent: number
  status: InvestmentStatus
  fundingMode: SettlementMode
  bankId?: string | null
  bankName?: string
  notes?: string
  date: string
  endDate?: string | null
  expectedReturn?: number
  currentReturn?: number
  transactions?: InvestmentTransactionDto[]
  createdAt: string
  updatedAt: string
}

export type InvestmentListResult = Paginated<InvestmentDto>

export interface InvestmentListParams {
  page?: number
  limit?: number
  search?: string
  investorId?: string
  status?: InvestmentStatus
  fromDate?: string
  toDate?: string
  sortBy?: 'date' | 'createdAt' | 'investmentAmount' | 'pendingAmount' | 'profitAmount' | 'status'
  sortOrder?: 'asc' | 'desc'
}

export interface CreateInvestmentBody {
  investorId: string
  investmentAmount: number
  tentativeDealPercent?: number
  fundingMode: SettlementMode
  bankId?: string | null
  notes?: string | null
  date: string
  endDate?: string | null
}

export type UpdateInvestmentBody = Partial<CreateInvestmentBody>

export interface CreateInvestmentTransactionBody {
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId?: string | null
  referenceNumber?: string | null
  remarks?: string | null
}

export type UpdateInvestmentTransactionBody = CreateInvestmentTransactionBody

export interface InvestmentTransactionMutationResult {
  transaction: InvestmentTransactionDto
  investment: InvestmentDto
}

export interface InvestmentTransactionDeleteResult {
  investment: InvestmentDto
}

import { apiRequest } from '../client'

export type TransferKind =
  | 'bank_to_cash'
  | 'cash_to_bank'
  | 'bank_to_bank'
  | 'bank_to_partner'
  | 'partner_to_cash'

export interface TransferLegDto {
  id: string
  registerType: 'bank' | 'cash' | 'partner'
  date: string
  title: string
  entryType: 'credit' | 'debit'
  amount: number
  bankId?: string
  bankName?: string
  partnerId?: string
  partnerName?: string
}

export interface TransferDetailDto {
  id: string
  kind: TransferKind
  date: string
  title: string
  amount: number
  bankId: string
  toBankId?: string
  partnerId?: string
  vendorId?: string
  vendorName?: string
  parentTransferId?: string
  reference?: string
  notes?: string
  legs: TransferLegDto[]
  childTransfers?: TransferDetailDto[]
}

export interface TransferResult {
  transferId: string
  bankEntry?: unknown
  cashEntry?: unknown
}

export interface UpdateTransferBody {
  amount: number
  date: string
  title: string
  vendorId?: string | null
  reference?: string
  notes?: string
}

export interface BankToCashBody {
  bankId: string
  vendorId?: string | null
  amount: number
  date: string
  title?: string
  reference?: string
  notes?: string
}

export interface BankToBankBody {
  fromBankId: string
  toBankId: string
  amount: number
  date: string
  title?: string
  reference?: string
  notes?: string
}

export interface BankToPartnerBody {
  bankId: string
  partnerId: string
  amount: number
  date: string
  title?: string
  reference?: string
  notes?: string
}

export interface PartnerToCashBody {
  partnerId: string
  parentTransferId: string
  amount: number
  date: string
  title?: string
  reference?: string
  notes?: string
}

export interface OpenBankToPartnerTransfer {
  id: string
  date: string
  amount: number
  bankId: string
  bankName: string
  partnerId: string
  partnerName: string
  reference?: string
  notes?: string
}

export async function transferBankToCash(body: BankToCashBody): Promise<TransferResult> {
  return apiRequest<TransferResult>('/transfers/bank-to-cash', { method: 'POST', body })
}

export async function transferCashToBank(body: BankToCashBody): Promise<TransferResult> {
  return apiRequest<TransferResult>('/transfers/cash-to-bank', { method: 'POST', body })
}

export async function transferBankToBank(body: BankToBankBody): Promise<TransferResult> {
  return apiRequest<TransferResult>('/transfers/bank-to-bank', { method: 'POST', body })
}

export async function transferBankToPartner(body: BankToPartnerBody): Promise<TransferResult> {
  return apiRequest<TransferResult>('/transfers/bank-to-partner', { method: 'POST', body })
}

export async function transferPartnerToCash(body: PartnerToCashBody): Promise<TransferResult> {
  return apiRequest<TransferResult>('/transfers/partner-to-cash', { method: 'POST', body })
}

export async function listOpenBankToPartnerTransfers(
  partnerId: string,
): Promise<OpenBankToPartnerTransfer[]> {
  return apiRequest<OpenBankToPartnerTransfer[]>(
    `/transfers/open-bank-to-partner?partnerId=${encodeURIComponent(partnerId)}`,
  )
}

export async function getTransfer(id: string): Promise<TransferDetailDto> {
  return apiRequest<TransferDetailDto>(`/transfers/${id}`)
}

export async function updateTransfer(
  id: string,
  body: UpdateTransferBody,
): Promise<TransferDetailDto> {
  return apiRequest<TransferDetailDto>(`/transfers/${id}`, { method: 'PATCH', body })
}

export async function deleteTransfer(id: string): Promise<void> {
  await apiRequest(`/transfers/${id}`, { method: 'DELETE' })
}

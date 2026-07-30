import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Field } from './ui'
import SearchSelect from './SearchSelect'
import { toOptions } from '../lib/refs'
import { blockNegativeNumberKeys, onNonNegativeChange } from '../lib/numbers'
import { formatCurrency, formatDate, todayISO } from '../lib/format'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'
import type { Lookups } from '../data/hooks'
import type { Bank } from '../types'
import * as transfersApi from '../api/resources/transfers'

type TransferType =
  | 'bank_to_cash'
  | 'cash_to_bank'
  | 'bank_to_bank'
  | 'bank_to_partner'
  | 'partner_to_cash'

const TRANSFER_LABELS: Record<TransferType, string> = {
  bank_to_cash: 'Bank → Cash',
  cash_to_bank: 'Cash → Bank',
  bank_to_bank: 'Bank → Bank',
  bank_to_partner: 'Bank → Partner',
  partner_to_cash: 'Partner → Cash',
}

interface Props {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  banks: Bank[]
  lookups: Lookups
  defaultBankId?: string | null
  editingTransfer?: transfersApi.TransferDetailDto | null
}

export default function FinanceTransferModal({
  open,
  onClose,
  onSuccess,
  banks,
  lookups,
  defaultBankId,
  editingTransfer,
}: Props) {
  const { toast } = useToast()
  const [transferType, setTransferType] = useState<TransferType>('bank_to_cash')
  const [date, setDate] = useState(todayISO())
  const [amount, setAmount] = useState<number | ''>('')
  const [bankId, setBankId] = useState<string | null>(defaultBankId ?? null)
  const [toBankId, setToBankId] = useState<string | null>(null)
  const [partnerId, setPartnerId] = useState<string | null>(null)
  const [vendorId, setVendorId] = useState<string | null>(null)
  const [parentTransferId, setParentTransferId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [reference, setReference] = useState('')
  const [notes, setNotes] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [openParentTransfers, setOpenParentTransfers] = useState<
    transfersApi.OpenBankToPartnerTransfer[]
  >([])
  const [loadingParents, setLoadingParents] = useState(false)
  const hasLinkedChildren = Boolean(editingTransfer?.childTransfers?.length)

  useEffect(() => {
    if (!open) return
    setDate(editingTransfer?.date ?? todayISO())
    setAmount(editingTransfer?.amount ?? '')
    setBankId(editingTransfer?.bankId ?? defaultBankId ?? null)
    setToBankId(editingTransfer?.toBankId ?? null)
    setPartnerId(editingTransfer?.partnerId ?? null)
    setVendorId(editingTransfer?.vendorId ?? null)
    setParentTransferId(editingTransfer?.parentTransferId ?? null)
    setTitle(editingTransfer?.title ?? '')
    setReference(editingTransfer?.reference ?? '')
    setNotes(editingTransfer?.notes ?? '')
    setErrors({})
    setTransferType(editingTransfer?.kind ?? 'bank_to_cash')
    setOpenParentTransfers([])
  }, [open, defaultBankId, editingTransfer])

  useEffect(() => {
    if (!open || transferType !== 'partner_to_cash' || !partnerId || editingTransfer) {
      if (!partnerId || transferType !== 'partner_to_cash') {
        setOpenParentTransfers([])
        if (!editingTransfer) setParentTransferId(null)
      }
      return
    }
    let cancelled = false
    void (async () => {
      setLoadingParents(true)
      try {
        const rows = await transfersApi.listOpenBankToPartnerTransfers(partnerId)
        if (cancelled) return
        setOpenParentTransfers(rows)
        if (rows.length === 1) {
          setParentTransferId(rows[0].id)
        } else if (!rows.some((r) => r.id === parentTransferId)) {
          setParentTransferId(null)
        }
      } catch (err) {
        if (!cancelled) {
          setOpenParentTransfers([])
          setParentTransferId(null)
          toast(messageFromApi(err), 'error')
        }
      } finally {
        if (!cancelled) setLoadingParents(false)
      }
    })()
    return () => { cancelled = true }
    // parentTransferId intentionally omitted — we only refresh when partner changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, transferType, partnerId, editingTransfer, toast])

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!date) e.date = 'Required'
    if (!amount || Number(amount) <= 0) e.amount = 'Amount must be greater than 0'
    if (editingTransfer && !title.trim()) e.title = 'Required'
    if (transferType === 'bank_to_bank') {
      if (!bankId) e.bankId = 'Source bank required'
      if (!toBankId) e.toBankId = 'Destination bank required'
      if (bankId && toBankId && bankId === toBankId) e.toBankId = 'Must differ from source'
    } else if (transferType === 'bank_to_partner') {
      if (!bankId) e.bankId = 'Bank required'
      if (!partnerId) e.partnerId = 'Partner required'
    } else if (transferType === 'partner_to_cash') {
      if (!partnerId) e.partnerId = 'Partner required'
      if (!parentTransferId) {
        e.parentTransferId = openParentTransfers.length === 0
          ? 'No open Bank → Partner transfer for this partner'
          : 'Select the open Bank → Partner transfer'
      }
    } else {
      if (!bankId) e.bankId = 'Bank required'
    }
    return e
  }

  const submit = async () => {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) return
    setSaving(true)
    try {
      const base = {
        amount: Number(amount),
        date,
        title: title.trim() || undefined,
        reference: reference.trim() || undefined,
        notes: notes.trim() || undefined,
      }
      if (editingTransfer) {
        await transfersApi.updateTransfer(editingTransfer.id, {
          ...base,
          title: title.trim(),
          vendorId:
            transferType === 'bank_to_cash' || transferType === 'cash_to_bank'
              ? vendorId
              : undefined,
        })
        toast('Transfer updated')
        onSuccess()
        onClose()
        return
      }
      switch (transferType) {
        case 'bank_to_cash':
          await transfersApi.transferBankToCash({ ...base, bankId: bankId!, vendorId })
          break
        case 'cash_to_bank':
          await transfersApi.transferCashToBank({ ...base, bankId: bankId!, vendorId })
          break
        case 'bank_to_bank':
          await transfersApi.transferBankToBank({
            ...base,
            fromBankId: bankId!,
            toBankId: toBankId!,
          })
          break
        case 'bank_to_partner':
          await transfersApi.transferBankToPartner({ ...base, bankId: bankId!, partnerId: partnerId! })
          break
        case 'partner_to_cash':
          await transfersApi.transferPartnerToCash({
            ...base,
            partnerId: partnerId!,
            parentTransferId: parentTransferId!,
          })
          break
      }
      toast('Transfer completed')
      onSuccess()
      onClose()
    } catch (err) {
      toast(messageFromApi(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      title={editingTransfer ? 'Edit Finance Transfer' : 'Finance Transfer'}
      subtitle={editingTransfer ? 'Changes update every linked ledger entry and balance' : 'Move funds between bank, cash, and partner accounts'}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={saving}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={() => void submit()} disabled={saving}>
            {saving ? 'Processing…' : editingTransfer ? 'Save changes' : 'Transfer'}
          </button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Transfer type" required full>
          <select
            className="select"
            value={transferType}
            onChange={(ev) => setTransferType(ev.target.value as TransferType)}
            disabled={Boolean(editingTransfer)}
          >
            {(Object.keys(TRANSFER_LABELS) as TransferType[]).map((k) => (
              <option key={k} value={k}>{TRANSFER_LABELS[k]}</option>
            ))}
          </select>
        </Field>

        <Field label="Date" required error={errors.date} hint={hasLinkedChildren ? 'Locked while partner-to-cash transfers are linked' : undefined}>
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} disabled={hasLinkedChildren} />
        </Field>

        <Field label="Amount" required error={errors.amount} hint={hasLinkedChildren ? 'Locked while partner-to-cash transfers are linked' : undefined}>
          <input
            className="input"
            type="number"
            min={0}
            step="any"
            value={amount}
            onKeyDown={blockNegativeNumberKeys}
            onChange={(e) => onNonNegativeChange(e.target.value, (n) => setAmount(n))}
            disabled={hasLinkedChildren}
          />
        </Field>

        {transferType !== 'partner_to_cash' && (
          <Field
            label={transferType === 'bank_to_bank' ? 'From bank' : 'Bank'}
            required
            error={errors.bankId}
          >
            <SearchSelect
              options={toOptions(banks, { selectedId: bankId, hint: (b) => b.accountNumber })}
              value={bankId}
              onChange={setBankId}
              placeholder="Select bank…"
              disabled={Boolean(editingTransfer)}
            />
          </Field>
        )}

        {transferType === 'bank_to_bank' && (
          <Field label="To bank" required error={errors.toBankId}>
            <SearchSelect
              options={toOptions(banks, { selectedId: toBankId, hint: (b) => b.accountNumber })}
              value={toBankId}
              onChange={setToBankId}
              placeholder="Select destination bank…"
              disabled={Boolean(editingTransfer)}
            />
          </Field>
        )}

        {(transferType === 'bank_to_cash' || transferType === 'cash_to_bank') && (
          <Field label="Party" hint="Optional — fetched from Vendor masters">
            <SearchSelect
              options={toOptions(lookups.vendors, { selectedId: vendorId })}
              value={vendorId}
              onChange={setVendorId}
              placeholder="Select party/vendor…"
            />
          </Field>
        )}

        {(transferType === 'bank_to_partner' || transferType === 'partner_to_cash') && (
          <Field
            label="Partner"
            required
            error={errors.partnerId}
            hint={
              transferType === 'partner_to_cash'
                ? 'From Partner master — used to complete an open Bank → Partner transfer'
                : undefined
            }
          >
            <SearchSelect
              options={toOptions(lookups.partners, { selectedId: partnerId })}
              value={partnerId}
              onChange={(id) => {
                setPartnerId(id)
                setParentTransferId(null)
              }}
              placeholder="Select partner…"
              disabled={Boolean(editingTransfer)}
            />
          </Field>
        )}

        {transferType === 'partner_to_cash' && !editingTransfer && partnerId && (
          <Field
            label="Open transfer"
            required={openParentTransfers.length > 1}
            error={errors.parentTransferId}
            hint={
              loadingParents
                ? 'Loading open Bank → Partner transfers…'
                : openParentTransfers.length === 0
                  ? 'Create a Bank → Partner transfer for this partner first'
                  : openParentTransfers.length === 1
                    ? 'Linked automatically to the open Bank → Partner transfer'
                    : 'Choose which open Bank → Partner transfer to complete'
            }
          >
            {openParentTransfers.length > 1 ? (
              <select
                className="select"
                value={parentTransferId ?? ''}
                onChange={(e) => setParentTransferId(e.target.value || null)}
              >
                <option value="">Select open transfer…</option>
                {openParentTransfers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {formatDate(t.date)} · {formatCurrency(t.amount)} · {t.bankName}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="input"
                disabled
                value={
                  loadingParents
                    ? 'Loading…'
                    : openParentTransfers[0]
                      ? `${formatDate(openParentTransfers[0].date)} · ${formatCurrency(openParentTransfers[0].amount)} · ${openParentTransfers[0].bankName}`
                      : 'No open transfer'
                }
              />
            )}
          </Field>
        )}

        <Field label="Title" required={Boolean(editingTransfer)} error={errors.title}>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional" />
        </Field>

        <Field label="Reference">
          <input className="input" value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>

        <Field label="Notes" full>
          <textarea className="input" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </Field>
      </div>
    </Modal>
  )
}

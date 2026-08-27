import { useEffect, useState } from 'react'
import Modal from './Modal'
import { Field } from './ui'
import { useToast } from './Toast'
import { messageFromApi } from '../lib/apiErrors'
import * as agenciesApi from '../api/resources/agencies'
import * as billImportApi from '../api/resources/billImport'
import { ApiError } from '../api/client'

interface CreateImportPartyModalProps {
  open: boolean
  initialName: string
  onClose: () => void
  onCreated: (name: string) => void
}

function isAlreadyExists(e: unknown): boolean {
  if (!(e instanceof ApiError)) return false
  if (e.status === 409) return true
  return /already exists|duplicate/i.test(e.message)
}

export default function CreateImportPartyModal({
  open,
  initialName,
  onClose,
  onCreated,
}: CreateImportPartyModalProps) {
  const { toast } = useToast()
  const [name, setName] = useState(initialName)
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (open) setName(initialName.trim())
  }, [open, initialName])

  const create = async () => {
    const trimmed = name.trim()
    if (!trimmed) return
    setCreating(true)
    try {
      // Agency create now reuses an existing master (or reactivates inactive).
      // Vendor ensure is idempotent when the name already exists.
      await agenciesApi.createAgency({ name: trimmed, status: 'active' })
      await billImportApi.createBillImportVendor(trimmed).catch((e) => {
        if (!isAlreadyExists(e)) throw e
      })
      toast(`Party "${trimmed}" is ready in Agency and Vendor master`)
      onCreated(trimmed)
      onClose()
    } catch (e) {
      toast(messageFromApi(e, 'Could not create party'), 'error')
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal
      open={open}
      title="Create party"
      subtitle="Add this Party Name to Agency Master and Vendor Master so the loan can be linked"
      size="sm"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose} disabled={creating}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            disabled={creating || !name.trim()}
            onClick={() => void create()}
          >
            {creating ? 'Creating…' : 'Create'}
          </button>
        </>
      }
    >
      <Field
        label="Party Name"
        required
        hint="Saved in Agency Master (company) and Vendor Master (individual) so Loan, Bank, and Bill rows can link"
      >
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Party name from Excel"
        />
      </Field>
    </Modal>
  )
}

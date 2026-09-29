import { useEffect, useRef, useState, type DragEvent } from 'react'
import { FileSpreadsheet, CloudUpload } from 'lucide-react'
import Modal from '../../../components/Modal'
import type { SpreadsheetDetail } from '../../../api/excelSheetTypes'
import { importSpreadsheet } from '../../../api/resources/excelSheets'
import { importUploadErrorMessage } from '../../../lib/apiErrors'
import { validateUploadFile } from '../../../lib/fileValidation'

interface Props {
  open: boolean
  onClose: () => void
  onImported: (sheet: SpreadsheetDetail) => void
}

type Phase = 'idle' | 'uploading' | 'processing'

export function validateSpreadsheetFile(file: File): string | null {
  if (/\.xls$/i.test(file.name)) {
    return 'Legacy .xls files are not supported. Please save the file as .xlsx and try again.'
  }
  if (!/\.xlsx$/i.test(file.name)) return 'Please choose an Excel workbook (.xlsx)'
  return validateUploadFile(file, { preset: 'excel' })
}

export default function ImportSheetModal({ open, onClose, onImported }: Props) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState(0)
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!open) {
      abortRef.current?.abort()
      setFile(null)
      setError(null)
      setPhase('idle')
      setProgress(0)
    }
  }, [open])

  const pick = (f: File | undefined | null) => {
    if (!f) return
    const err = validateSpreadsheetFile(f)
    setFile(err ? null : f)
    setError(err)
  }

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    setDragging(false)
    if (phase === 'idle') pick(e.dataTransfer.files?.[0])
  }

  const start = async () => {
    if (!file) return
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setError(null)
    setPhase('uploading')
    setProgress(0)
    try {
      const result = await importSpreadsheet(
        file,
        (pct) => {
          setProgress(pct)
          if (pct >= 100) setPhase('processing')
        },
        ctrl.signal,
      )
      onImported(result)
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return
      setError(importUploadErrorMessage(e, 'Import failed. Check the file and try again.'))
      setPhase('idle')
    }
  }

  const busy = phase !== 'idle'

  return (
    <Modal
      open={open}
      title="Import Excel file"
      subtitle="Creates a new spreadsheet from an .xlsx workbook (all sheets, values, formulas and basic formatting)."
      onClose={() => {
        abortRef.current?.abort()
        onClose()
      }}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {busy ? 'Cancel' : 'Close'}
          </button>
          <button type="button" className="btn btn--primary" onClick={() => void start()} disabled={!file || busy}>
            {phase === 'uploading' ? 'Uploading…' : phase === 'processing' ? 'Processing…' : 'Import'}
          </button>
        </>
      }
    >
      <div
        className={`bank-import-dropzone xs-dropzone${dragging ? ' xs-dropzone--active' : ''}`}
        role="button"
        tabIndex={0}
        aria-label="Choose an .xlsx file to import"
        onClick={() => !busy && inputRef.current?.click()}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !busy) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        onDragOver={(e) => {
          e.preventDefault()
          if (!busy) setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        {file ? <FileSpreadsheet size={28} aria-hidden /> : <CloudUpload size={28} aria-hidden />}
        <div className="xs-dropzone__title">{file ? file.name : 'Drop an .xlsx file here or click to browse'}</div>
        <div className="muted xs-dropzone__hint">
          {file ? `${(file.size / 1024).toFixed(0)} KB` : 'Max 10 MB · up to 50 sheets · legacy .xls is not supported'}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          hidden
          onChange={(e) => {
            pick(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>

      {busy && (
        <div className="xs-progress" role="status" aria-live="polite">
          <div className="xs-progress__bar">
            <div
              className={`xs-progress__fill${phase === 'processing' ? ' xs-progress__fill--indeterminate' : ''}`}
              style={{ width: phase === 'processing' ? '100%' : `${progress}%` }}
            />
          </div>
          <div className="muted xs-progress__label">
            {phase === 'processing' ? 'Processing workbook on the server…' : `Uploading… ${progress}%`}
          </div>
        </div>
      )}

      {error && (
        <div className="field__error xs-import-error" role="alert">
          {error}
        </div>
      )}
    </Modal>
  )
}

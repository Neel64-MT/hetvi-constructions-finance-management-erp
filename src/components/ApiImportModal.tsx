import { useRef, useState } from 'react'
import { Download, Upload, FileSpreadsheet, AlertTriangle, CheckCircle2 } from 'lucide-react'
import Modal from './Modal'
import { downloadSheet } from '../lib/excel'
import { PRESET_ACCEPT, validateUploadFile } from '../lib/fileValidation'
import * as importsApi from '../api/resources/imports'
import type { ImportResultDto } from '../api/commonTypes'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from './Toast'

interface ApiImportModalProps {
  open: boolean
  onClose: () => void
  title: string
  resource: string
  templateName: string
  headers: string[]
  sampleRow: Record<string, string>
  /** Shown under expected columns (e.g. which fields are optional). */
  columnsHint?: string
  onImported?: (result: ImportResultDto) => void
}

export default function ApiImportModal({
  open,
  onClose,
  title,
  resource,
  templateName,
  headers,
  sampleRow,
  columnsHint,
  onImported,
}: ApiImportModalProps) {
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [dryResult, setDryResult] = useState<ImportResultDto | null>(null)
  const [error, setError] = useState<string | null>(null)

  const reset = () => {
    setFile(null)
    setProgress(0)
    setBusy(false)
    setDryResult(null)
    setError(null)
  }

  const close = () => {
    reset()
    onClose()
  }

  const runDry = async (f: File) => {
    setBusy(true)
    setError(null)
    setDryResult(null)
    setProgress(0)
    try {
      const result = await importsApi.runImport(resource, f, {
        dryRun: true,
        onProgress: setProgress,
      })
      setDryResult(result)
      if (result.failed > 0) {
        toast(`Validation found ${result.failed} error(s)`, 'warning')
      } else {
        toast(`Ready to import ${result.success} row(s)`, 'info')
      }
    } catch (e) {
      const msg = messageFromApi(e, 'Import validation failed')
      setError(msg)
      toast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  const onPickFile = (f: File) => {
    const validationError = validateUploadFile(f, { preset: 'import' })
    if (validationError) {
      setError(validationError)
      toast(validationError, 'error')
      return
    }
    setFile(f)
    void runDry(f)
  }

  const commit = async () => {
    if (!file) return
    setBusy(true)
    setError(null)
    setProgress(0)
    try {
      const result = await importsApi.runImport(resource, file, {
        dryRun: false,
        onProgress: setProgress,
      })
      if (result.failed > 0) {
        toast(
          `Imported ${result.success}; ${result.failed} failed${
            result.skipped ? `; ${result.skipped} skipped` : ''
          }`,
          'warning',
        )
      } else if (result.skipped && result.skipped > 0) {
        toast(`Imported ${result.success}; ${result.skipped} skipped (already exist)`)
      } else {
        toast(`Imported ${result.success} row${result.success === 1 ? '' : 's'}`)
      }
      onImported?.(result)
      close()
    } catch (e) {
      const msg = messageFromApi(e, 'Import failed')
      setError(msg)
      toast(msg, 'error')
    } finally {
      setBusy(false)
    }
  }

  const canCommit = !!file && !!dryResult && dryResult.success > 0 && !busy

  return (
    <Modal
      open={open}
      title={title}
      subtitle="Download the template, fill it in, then upload. Validation runs before import."
      size="lg"
      onClose={close}
      footer={
        <div className="row row--between" style={{ width: '100%' }}>
          <div className="muted" style={{ fontSize: 12.5 }}>
            {dryResult
              ? `${dryResult.success} valid · ${dryResult.failed} with errors${
                  dryResult.skipped ? ` · ${dryResult.skipped} skipped (already exist)` : ''
                } · ${dryResult.total} total`
              : file
                ? file.name
                : 'No file loaded'}
          </div>
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn--primary" disabled={!canCommit} onClick={() => void commit()}>
              {busy ? 'Working…' : `Import ${dryResult?.success ?? 0} rows`}
            </button>
          </div>
        </div>
      }
    >
      <div className="row" style={{ gap: 10, marginBottom: 18 }}>
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={() => void downloadSheet(templateName, [sampleRow], headers)}
        >
          <Download size={15} /> Download template
        </button>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={() => fileRef.current?.click()}>
          <Upload size={15} /> Upload file
        </button>
        <input
          ref={fileRef}
          type="file"
          accept={PRESET_ACCEPT.import}
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) onPickFile(f)
            e.target.value = ''
          }}
        />
        {file && (
          <span className="chip">
            <FileSpreadsheet size={14} /> {file.name}
          </span>
        )}
      </div>

      {!dryResult && !error && (
        <div className="summary-box" style={{ fontSize: 13 }}>
          <strong>Expected columns:</strong>
          <div className="muted" style={{ marginTop: 6 }}>{headers.join(' · ')}</div>
          {columnsHint ? (
            <div className="muted" style={{ marginTop: 8, fontSize: 12.5 }}>{columnsHint}</div>
          ) : null}
        </div>
      )}

      {busy && (
        <div style={{ marginBottom: 14 }}>
          <div className="muted" style={{ fontSize: 12.5, marginBottom: 4 }}>
            {dryResult ? 'Importing…' : 'Validating…'} {progress}%
          </div>
          <div style={{ height: 6, borderRadius: 4, background: 'var(--surface-3)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: 'var(--blue)' }} />
          </div>
        </div>
      )}

      {error && (
        <div className="row" style={{ gap: 6, marginBottom: 12, color: 'var(--red)', fontSize: 13 }}>
          <AlertTriangle size={15} /> {error}
        </div>
      )}

      {dryResult && (
        <div>
          <div className="row" style={{ gap: 8, marginBottom: 12 }}>
            <span className="chip" style={{ color: 'var(--green)' }}>
              <CheckCircle2 size={14} /> {dryResult.success} ok
            </span>
            {(dryResult.skipped ?? 0) > 0 && (
              <span className="chip">{dryResult.skipped} skipped</span>
            )}
            {dryResult.failed > 0 && (
              <span className="chip" style={{ color: 'var(--red)' }}>
                <AlertTriangle size={14} /> {dryResult.failed} errors
              </span>
            )}
          </div>
          {dryResult.errors.length > 0 && (
            <div style={{ overflowX: 'auto', maxHeight: 280 }}>
              <table className="import-table">
                <thead>
                  <tr>
                    <th>Row</th>
                    <th>Field</th>
                    <th>Message</th>
                  </tr>
                </thead>
                <tbody>
                  {dryResult.errors.map((err, i) => (
                    <tr key={`${err.row}-${i}`} className="import-row-error">
                      <td>{err.row}</td>
                      <td>{err.field ?? '—'}</td>
                      <td className="import-cell-error">{err.message}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

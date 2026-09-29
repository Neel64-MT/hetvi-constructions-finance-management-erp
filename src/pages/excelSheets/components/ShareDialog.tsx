import { useCallback, useEffect, useState } from 'react'
import { Trash2, UserPlus } from 'lucide-react'
import Modal from '../../../components/Modal'
import { useToast } from '../../../components/Toast'
import type { AccessEntry, ShareCandidate } from '../../../api/excelSheetTypes'
import { listAccess, revokeAccess, searchShareCandidates, setAccess } from '../../../api/resources/excelSheets'
import { messageFromApi } from '../../../lib/apiErrors'
import { useDebouncedValue } from '../../../lib/useDebouncedValue'

interface Props {
  open: boolean
  spreadsheetId: string
  spreadsheetName: string
  onClose: () => void
}

type ShareRole = 'editor' | 'viewer'

export default function ShareDialog({ open, spreadsheetId, spreadsheetName, onClose }: Props) {
  const { toast } = useToast()
  const [entries, setEntries] = useState<AccessEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [candidates, setCandidates] = useState<ShareCandidate[]>([])
  const [role, setRole] = useState<ShareRole>('editor')
  const [busy, setBusy] = useState<string | null>(null)
  const debounced = useDebouncedValue(search.trim(), 300)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setEntries(await listAccess(spreadsheetId))
      setError(null)
    } catch (e) {
      setError(messageFromApi(e, 'Could not load people with access'))
    } finally {
      setLoading(false)
    }
  }, [spreadsheetId])

  useEffect(() => {
    if (open) void load()
    else {
      setSearch('')
      setCandidates([])
    }
  }, [open, load])

  useEffect(() => {
    if (!open || debounced.length < 2) {
      setCandidates([])
      return
    }
    const ctrl = new AbortController()
    searchShareCandidates(debounced, ctrl.signal)
      .then(setCandidates)
      .catch(() => {
        if (!ctrl.signal.aborted) setCandidates([])
      })
    return () => ctrl.abort()
  }, [open, debounced])

  const grant = async (userId: string, nextRole: ShareRole) => {
    setBusy(userId)
    try {
      await setAccess(spreadsheetId, userId, nextRole)
      await load()
      setSearch('')
      toast('Access updated')
    } catch (e) {
      toast(messageFromApi(e, 'Could not update access'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const revoke = async (userId: string) => {
    setBusy(userId)
    try {
      await revokeAccess(spreadsheetId, userId)
      setEntries((list) => list.filter((e) => e.userId !== userId))
      toast('Access removed', 'info')
    } catch (e) {
      toast(messageFromApi(e, 'Could not remove access'), 'error')
    } finally {
      setBusy(null)
    }
  }

  const existing = new Set(entries.map((e) => e.userId))
  const suggestions = candidates.filter((c) => !existing.has(c.id))

  return (
    <Modal
      open={open}
      title={`Share "${spreadsheetName}"`}
      subtitle="Editors can change cells and sheets. Viewers can only read and export."
      onClose={onClose}
      footer={<button type="button" className="btn btn--primary" onClick={onClose}>Done</button>}
    >
      <div className="xs-share-add">
        <input
          className="input"
          placeholder="Search people by name or email"
          aria-label="Search people to share with"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select className="select xs-share-role" value={role} onChange={(e) => setRole(e.target.value as ShareRole)} aria-label="Role for new people">
          <option value="editor">Editor</option>
          <option value="viewer">Viewer</option>
        </select>
      </div>
      {debounced.length >= 2 && (
        <ul className="xs-share-list xs-share-list--suggest" aria-label="Matching people">
          {suggestions.length === 0 && <li className="muted xs-share-empty">No matching people</li>}
          {suggestions.map((c) => (
            <li key={c.id} className="xs-share-row">
              <span className="xs-share-person">
                <span className="xs-avatar" aria-hidden>{c.name.slice(0, 1).toUpperCase()}</span>
                <span>
                  <span className="cell-strong">{c.name}</span>
                  <span className="muted xs-share-email">{c.email}</span>
                </span>
              </span>
              <button type="button" className="btn btn--sm" disabled={busy === c.id} onClick={() => void grant(c.id, role)}>
                <UserPlus size={14} /> Add as {role}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="xs-share-title">People with access</div>
      {error && <div className="field__error" role="alert">{error}</div>}
      {loading && entries.length === 0 ? (
        <div className="muted">Loading…</div>
      ) : (
        <ul className="xs-share-list" aria-label="People with access">
          {entries.map((e) => (
            <li key={e.userId} className="xs-share-row">
              <span className="xs-share-person">
                <span className="xs-avatar" aria-hidden>{e.name.slice(0, 1).toUpperCase()}</span>
                <span>
                  <span className="cell-strong">{e.name}</span>
                  <span className="muted xs-share-email">{e.email}</span>
                </span>
              </span>
              {e.role === 'owner' ? (
                <span className="muted">Owner</span>
              ) : (
                <span className="xs-share-actions">
                  <select
                    className="select xs-share-role"
                    value={e.role}
                    disabled={busy === e.userId}
                    aria-label={`Role for ${e.name}`}
                    onChange={(ev) => void grant(e.userId, ev.target.value as ShareRole)}
                  >
                    <option value="editor">Editor</option>
                    <option value="viewer">Viewer</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    title="Remove access"
                    aria-label={`Remove access for ${e.name}`}
                    disabled={busy === e.userId}
                    onClick={() => void revoke(e.userId)}
                  >
                    <Trash2 size={15} />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </Modal>
  )
}

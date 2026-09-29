import { AlertTriangle } from 'lucide-react'
import { toA1 } from '../../../lib/spreadsheet/address'
import type { CellConflict } from '../hooks/useAutosave'

interface Props {
  conflict: CellConflict
  onKeepMine: () => void
  onUseTheirs: () => void
}

export default function ConflictBanner({ conflict, onKeepMine, onUseTheirs }: Props) {
  const cells = conflict.mine.map((m) => toA1(m.row, m.col))
  const shown = cells.slice(0, 6).join(', ') + (cells.length > 6 ? ` and ${cells.length - 6} more` : '')
  return (
    <div className="xs-banner xs-banner--warning" role="alert">
      <AlertTriangle size={16} aria-hidden />
      <span>
        {cells.length === 1 ? 'Cell' : `${cells.length} cells`} <strong>{shown}</strong>{' '}
        {cells.length === 1 ? 'was' : 'were'} changed by someone else while you were editing. Your version has not been saved yet.
      </span>
      <span className="xs-banner__actions">
        <button type="button" className="btn btn--sm" onClick={onUseTheirs}>Use their changes</button>
        <button type="button" className="btn btn--sm btn--primary" onClick={onKeepMine}>Keep my changes</button>
      </span>
    </div>
  )
}

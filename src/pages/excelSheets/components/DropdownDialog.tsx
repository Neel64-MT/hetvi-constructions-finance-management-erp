import { useEffect, useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import Modal from '../../../components/Modal'
import { parseRange, type CellRange } from '../../../lib/spreadsheet/address'
import { CHIP_COLORS, cleanOptions, DEFAULT_CHIP_COLOR } from '../../../lib/spreadsheet/dropdownOps'
import { SHEET_RULE_LIMITS, type DropdownOption, type DropdownRule } from '../../../lib/spreadsheet/sheetRules'

export interface DropdownDraft {
  range: CellRange
  options: DropdownOption[]
  strict: boolean
}

interface Props {
  open: boolean
  /** A1 range the dialog starts with. */
  rangeText: string
  /** Rule being edited, if the range already has one. */
  rule?: DropdownRule
  /** Values suggested as options for a new rule (e.g. distinct values already in the range). */
  seed: string[]
  rowCount: number
  columnCount: number
  onSave: (draft: DropdownDraft) => void
  onRemove: () => void
  onClose: () => void
}

type Row = { key: number; value: string; color: string }

const CONTROL = /[\u0000-\u001f\u007f]/g

export default function DropdownDialog({ open, rangeText, rule, seed, rowCount, columnCount, onSave, onRemove, onClose }: Props) {
  const [range, setRange] = useState(rangeText)
  const [rows, setRows] = useState<Row[]>([])
  const [strict, setStrict] = useState(false)
  const [palette, setPalette] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const nextKey = useRef(0)
  const listRef = useRef<HTMLDivElement>(null)
  const focusKey = useRef<number | null>(null)

  const makeRow = (value = '', color?: string): Row => {
    const key = nextKey.current++
    return { key, value, color: color ?? CHIP_COLORS[key % CHIP_COLORS.length] }
  }

  useEffect(() => {
    if (!open) return
    nextKey.current = 0
    setRange(rangeText)
    setStrict(rule?.strict ?? false)
    setError(null)
    setPalette(null)
    const start = rule ? rule.options.map((o) => makeRow(o.value, o.color ?? DEFAULT_CHIP_COLOR)) : seed.map((v) => makeRow(v))
    setRows(start.length ? start : [makeRow(), makeRow()])
  }, [open])

  useEffect(() => {
    if (focusKey.current === null) return
    listRef.current?.querySelector<HTMLInputElement>(`[data-key="${focusKey.current}"]`)?.focus()
    focusKey.current = null
  }, [rows])

  const addRow = (after?: number) => {
    if (rows.length >= SHEET_RULE_LIMITS.MAX_OPTIONS) return
    const row = makeRow()
    focusKey.current = row.key
    setRows((list) => {
      const i = after === undefined ? list.length : list.findIndex((r) => r.key === after) + 1
      return [...list.slice(0, i), row, ...list.slice(i)]
    })
  }

  const update = (key: number, patch: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const save = () => {
    const parsed = parseRange(range.trim().replace(/\$/g, ''))
    if (!parsed) return setError('Enter a range such as A1:A20')
    if (parsed.r2 >= rowCount || parsed.c2 >= columnCount) return setError('The range goes past the end of the sheet')
    const tooLong = rows.find((r) => r.value.trim().length > SHEET_RULE_LIMITS.MAX_OPTION_LENGTH)
    if (tooLong) return setError(`Options can be at most ${SHEET_RULE_LIMITS.MAX_OPTION_LENGTH} characters`)
    const options = cleanOptions(rows.map((r) => ({ value: r.value.replace(CONTROL, ''), color: r.color })))
    if (options.length === 0) return setError('Add at least one option')
    onSave({ range: parsed, options, strict })
  }

  return (
    <Modal
      open={open}
      title={rule ? 'Edit dropdown' : 'Add dropdown'}
      subtitle="People pick a value from this list when they edit these cells."
      onClose={onClose}
      footer={
        <>
          {rule && (
            <button type="button" className="btn btn--danger xs-dd-remove" onClick={onRemove}>
              <Trash2 size={14} /> Remove dropdown
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="button" className="btn btn--primary" onClick={save}>Done</button>
        </>
      }
    >
      <label className="field">
        <span className="field__label">Apply to range</span>
        <input className="input" value={range} onChange={(e) => setRange(e.target.value)} aria-label="Apply to range" placeholder="A1:A20" />
      </label>

      <div className="field__label xs-dd-label">Options</div>
      <div className="xs-dd-options" ref={listRef}>
        {rows.map((r, i) => (
          <div key={r.key} className="xs-dd-option">
            <button
              type="button"
              className="xs-swatch xs-dd-swatch"
              style={{ background: r.color }}
              title="Chip color"
              aria-label={`Color for option ${i + 1}`}
              aria-expanded={palette === r.key}
              onClick={() => setPalette((p) => (p === r.key ? null : r.key))}
            />
            <input
              className="input"
              data-key={r.key}
              value={r.value}
              maxLength={SHEET_RULE_LIMITS.MAX_OPTION_LENGTH}
              placeholder={`Option ${i + 1}`}
              aria-label={`Option ${i + 1}`}
              onChange={(e) => update(r.key, { value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addRow(r.key)
                }
              }}
            />
            <button
              type="button"
              className="icon-btn icon-btn--danger"
              title="Remove option"
              aria-label={`Remove option ${i + 1}`}
              disabled={rows.length === 1}
              onClick={() => setRows((list) => list.filter((x) => x.key !== r.key))}
            >
              <Trash2 size={15} />
            </button>
            {palette === r.key && (
              <div className="xs-dd-palette" role="listbox" aria-label="Chip colors">
                {CHIP_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    role="option"
                    aria-selected={c === r.color}
                    className={`xs-swatch${c === r.color ? ' is-on' : ''}`}
                    style={{ background: c }}
                    aria-label={c}
                    onClick={() => {
                      update(r.key, { color: c })
                      setPalette(null)
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
      <button type="button" className="btn btn--sm xs-dd-add" onClick={() => addRow()} disabled={rows.length >= SHEET_RULE_LIMITS.MAX_OPTIONS}>
        <Plus size={14} /> Add another item
      </button>

      <fieldset className="xs-dd-mode">
        <legend className="field__label">If the data is invalid</legend>
        <label>
          <input type="radio" name="dd-mode" checked={!strict} onChange={() => setStrict(false)} /> Show a warning
        </label>
        <label>
          <input type="radio" name="dd-mode" checked={strict} onChange={() => setStrict(true)} /> Reject the input
        </label>
      </fieldset>
      {error && <div className="field__error" role="alert">{error}</div>}
    </Modal>
  )
}

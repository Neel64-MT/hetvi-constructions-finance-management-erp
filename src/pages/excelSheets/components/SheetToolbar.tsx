import type { ReactNode } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, ArrowDownToLine, ArrowUpToLine, Baseline,
  Bold, Grid3x3, Italic, ListFilter, PaintBucket, Redo2, RemoveFormatting, Snowflake, SquareChevronDown, Strikethrough,
  TableCellsMerge, Underline, Undo2, WrapText,
} from 'lucide-react'
import type { CellFormat, DateFormatKind, NumberFormatKind } from '../../../api/excelSheetTypes'
import type { BorderMode } from '../../../lib/spreadsheet/formatOps'
import type { MergeMode } from '../../../lib/spreadsheet/mergeOps'
import ToolbarMenu from './ToolbarMenu'

type Flag = 'b' | 'i' | 'u' | 's' | 'wrap'

interface Props {
  format: CellFormat | null
  readOnly: boolean
  canUndo: boolean
  canRedo: boolean
  frozenRows: number
  frozenCols: number
  activeRow: number
  activeCol: number
  onUndo: () => void
  onRedo: () => void
  onToggle: (flag: Flag) => void
  onSet: (patch: Partial<CellFormat>) => void
  onDecimals: (delta: 1 | -1) => void
  onBorders: (mode: BorderMode) => void
  onClearFormat: () => void
  onFreeze: (axis: 'rows' | 'cols', count: number) => void
  /** The selection spans several cells (merge options are enabled). */
  canMerge: boolean
  /** The selection touches at least one merge. */
  canUnmerge: boolean
  onMerge: (mode: MergeMode) => void
  onUnmerge: () => void
  /** The active cell has a dropdown. */
  hasDropdown: boolean
  onDropdown: () => void
  /** The sheet has a filter (the button then removes it). */
  hasFilter: boolean
  onToggleFilter: () => void
}

const MERGES: { mode: MergeMode; label: string }[] = [
  { mode: 'all', label: 'Merge all' },
  { mode: 'horizontal', label: 'Merge horizontally' },
  { mode: 'vertical', label: 'Merge vertically' },
]

const NUMBER_FORMATS: { value: NumberFormatKind; label: string; sample: string }[] = [
  { value: 'general', label: 'Automatic', sample: '1234.5' },
  { value: 'number', label: 'Number', sample: '1,235' },
  { value: 'decimal', label: 'Decimal', sample: '1,234.50' },
  { value: 'currency', label: 'Currency', sample: '₹1,234.50' },
  { value: 'percent', label: 'Percent', sample: '12.5%' },
  { value: 'date', label: 'Date', sample: '29/09/2026' },
  { value: 'datetime', label: 'Date time', sample: '29/09/2026 14:30' },
  { value: 'text', label: 'Plain text', sample: 'Abc' },
]

const DATE_FORMATS: DateFormatKind[] = ['dd/mm/yyyy', 'mm/dd/yyyy', 'yyyy-mm-dd', 'dd-mmm-yyyy']
const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 24, 30, 36]
const PALETTE = [
  '#000000', '#434343', '#666666', '#999999', '#cccccc', '#ffffff',
  '#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa',
  '#ffcdd2', '#ffe0b2', '#fff9c4', '#c8e6c9', '#bbdefb', '#e1bee7',
]
const BORDERS: { mode: BorderMode; label: string }[] = [
  { mode: 'all', label: 'All borders' },
  { mode: 'outer', label: 'Outer borders' },
  { mode: 'inner', label: 'Inner borders' },
  { mode: 'top', label: 'Top border' },
  { mode: 'bottom', label: 'Bottom border' },
  { mode: 'left', label: 'Left border' },
  { mode: 'right', label: 'Right border' },
  { mode: 'none', label: 'Clear borders' },
]

function Btn({ title, on, disabled, onClick, children }: { title: string; on?: boolean; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      className={`xs-tbtn${on ? ' is-on' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={on === undefined ? undefined : on}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}

function Palette({ onPick, close, noneLabel }: { onPick: (c: string | undefined) => void; close: () => void; noneLabel: string }) {
  return (
    <div className="xs-palette">
      <button type="button" className="xs-menu-item" onClick={() => { onPick(undefined); close() }}>{noneLabel}</button>
      <div className="xs-palette__grid">
        {PALETTE.map((c) => (
          <button
            key={c}
            type="button"
            className="xs-swatch"
            style={{ background: c }}
            title={c}
            aria-label={c}
            onClick={() => { onPick(c); close() }}
          />
        ))}
      </div>
      <label className="xs-palette__custom">
        Custom
        <input type="color" onChange={(e) => onPick(e.target.value)} onBlur={close} />
      </label>
    </div>
  )
}

export default function SheetToolbar(p: Props) {
  const f = p.format ?? {}
  const ro = p.readOnly
  const nf = f.nf ?? 'general'
  return (
    <div className="xs-toolbar" role="toolbar" aria-label="Formatting">
      <Btn title="Undo (Ctrl+Z)" disabled={ro || !p.canUndo} onClick={p.onUndo}><Undo2 size={16} /></Btn>
      <Btn title="Redo (Ctrl+Y)" disabled={ro || !p.canRedo} onClick={p.onRedo}><Redo2 size={16} /></Btn>
      <span className="xs-tsep" />

      <ToolbarMenu title="Number format" label={<span className="xs-tlabel">{NUMBER_FORMATS.find((x) => x.value === nf)?.label}</span>} disabled={ro}>
        {(close) => (
          <>
            {NUMBER_FORMATS.map((x) => (
              <button
                key={x.value}
                type="button"
                role="menuitemradio"
                aria-checked={nf === x.value}
                className={`xs-menu-item${nf === x.value ? ' is-on' : ''}`}
                onClick={() => { p.onSet({ nf: x.value === 'general' ? undefined : x.value }); close() }}
              >
                <span>{x.label}</span>
                <span className="muted">{x.sample}</span>
              </button>
            ))}
            {(nf === 'date' || nf === 'datetime') && (
              <>
                <div className="xs-menu-sep" />
                {DATE_FORMATS.map((d) => (
                  <button
                    key={d}
                    type="button"
                    role="menuitemradio"
                    aria-checked={(f.df ?? 'dd/mm/yyyy') === d}
                    className={`xs-menu-item${(f.df ?? 'dd/mm/yyyy') === d ? ' is-on' : ''}`}
                    onClick={() => { p.onSet({ df: d === 'dd/mm/yyyy' ? undefined : d }); close() }}
                  >
                    {d}
                  </button>
                ))}
              </>
            )}
          </>
        )}
      </ToolbarMenu>
      <Btn title="Decrease decimal places" disabled={ro} onClick={() => p.onDecimals(-1)}><span className="xs-tlabel">.0</span></Btn>
      <Btn title="Increase decimal places" disabled={ro} onClick={() => p.onDecimals(1)}><span className="xs-tlabel">.00</span></Btn>
      <span className="xs-tsep" />

      <label className="xs-fontsize" title="Font size">
        <span className="xs-sr-only">Font size</span>
        <select
          value={f.fs ?? 10}
          disabled={ro}
          onChange={(e) => p.onSet({ fs: Number(e.target.value) === 10 ? undefined : Number(e.target.value) })}
        >
          {FONT_SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      <Btn title="Bold (Ctrl+B)" on={!!f.b} disabled={ro} onClick={() => p.onToggle('b')}><Bold size={16} /></Btn>
      <Btn title="Italic (Ctrl+I)" on={!!f.i} disabled={ro} onClick={() => p.onToggle('i')}><Italic size={16} /></Btn>
      <Btn title="Underline (Ctrl+U)" on={!!f.u} disabled={ro} onClick={() => p.onToggle('u')}><Underline size={16} /></Btn>
      <Btn title="Strikethrough (Alt+Shift+5)" on={!!f.s} disabled={ro} onClick={() => p.onToggle('s')}><Strikethrough size={16} /></Btn>
      <ToolbarMenu title="Text color" disabled={ro} label={<span className="xs-color-icon"><Baseline size={16} /><i style={{ background: f.fc ?? '#000' }} /></span>}>
        {(close) => <Palette onPick={(c) => p.onSet({ fc: c })} close={close} noneLabel="Reset text color" />}
      </ToolbarMenu>
      <ToolbarMenu title="Fill color" disabled={ro} label={<span className="xs-color-icon"><PaintBucket size={16} /><i style={{ background: f.bg ?? 'transparent' }} /></span>}>
        {(close) => <Palette onPick={(c) => p.onSet({ bg: c })} close={close} noneLabel="No fill" />}
      </ToolbarMenu>
      <ToolbarMenu title="Borders" disabled={ro} label={<Grid3x3 size={16} />}>
        {(close) => BORDERS.map((b) => (
          <button key={b.mode} type="button" className="xs-menu-item" onClick={() => { p.onBorders(b.mode); close() }}>{b.label}</button>
        ))}
      </ToolbarMenu>
      <ToolbarMenu title="Merge cells" disabled={ro || (!p.canMerge && !p.canUnmerge)} label={<TableCellsMerge size={16} />}>
        {(close) => (
          <>
            {MERGES.map((m) => (
              <button key={m.mode} type="button" className="xs-menu-item" disabled={!p.canMerge} onClick={() => { p.onMerge(m.mode); close() }}>
                {m.label}
              </button>
            ))}
            <div className="xs-menu-sep" />
            <button type="button" className="xs-menu-item" disabled={!p.canUnmerge} onClick={() => { p.onUnmerge(); close() }}>Unmerge</button>
          </>
        )}
      </ToolbarMenu>
      <span className="xs-tsep" />

      <Btn title="Align left" on={f.ha === 'left'} disabled={ro} onClick={() => p.onSet({ ha: f.ha === 'left' ? undefined : 'left' })}><AlignLeft size={16} /></Btn>
      <Btn title="Align center" on={f.ha === 'center'} disabled={ro} onClick={() => p.onSet({ ha: f.ha === 'center' ? undefined : 'center' })}><AlignCenter size={16} /></Btn>
      <Btn title="Align right" on={f.ha === 'right'} disabled={ro} onClick={() => p.onSet({ ha: f.ha === 'right' ? undefined : 'right' })}><AlignRight size={16} /></Btn>
      <Btn title="Align top" on={f.va === 'top'} disabled={ro} onClick={() => p.onSet({ va: f.va === 'top' ? undefined : 'top' })}><ArrowUpToLine size={16} /></Btn>
      <Btn title="Align middle" on={f.va === 'middle'} disabled={ro} onClick={() => p.onSet({ va: f.va === 'middle' ? undefined : 'middle' })}><AlignVerticalJustifyCenter size={16} /></Btn>
      <Btn title="Align bottom" on={!f.va || f.va === 'bottom'} disabled={ro} onClick={() => p.onSet({ va: undefined })}><ArrowDownToLine size={16} /></Btn>
      <Btn title="Wrap text" on={!!f.wrap} disabled={ro} onClick={() => p.onToggle('wrap')}><WrapText size={16} /></Btn>
      <span className="xs-tsep" />

      <Btn title={p.hasDropdown ? 'Edit dropdown' : 'Add dropdown'} on={p.hasDropdown} disabled={ro} onClick={p.onDropdown}><SquareChevronDown size={16} /></Btn>
      <Btn title={p.hasFilter ? 'Remove filter' : 'Create a filter'} on={p.hasFilter} onClick={p.onToggleFilter}><ListFilter size={16} /></Btn>

      <ToolbarMenu title="Freeze rows and columns" disabled={ro} label={<Snowflake size={16} />}>
        {(close) => (
          <>
            <div className="xs-menu-head">Rows</div>
            {[0, 1, 2].map((n) => (
              <button key={`r${n}`} type="button" className={`xs-menu-item${p.frozenRows === n ? ' is-on' : ''}`} onClick={() => { p.onFreeze('rows', n); close() }}>
                {n === 0 ? 'No rows' : `${n} row${n > 1 ? 's' : ''}`}
              </button>
            ))}
            {p.activeRow + 1 > 2 && p.activeRow + 1 <= 100 && (
              <button type="button" className="xs-menu-item" onClick={() => { p.onFreeze('rows', p.activeRow + 1); close() }}>
                Up to row {p.activeRow + 1}
              </button>
            )}
            <div className="xs-menu-sep" />
            <div className="xs-menu-head">Columns</div>
            {[0, 1, 2].map((n) => (
              <button key={`c${n}`} type="button" className={`xs-menu-item${p.frozenCols === n ? ' is-on' : ''}`} onClick={() => { p.onFreeze('cols', n); close() }}>
                {n === 0 ? 'No columns' : `${n} column${n > 1 ? 's' : ''}`}
              </button>
            ))}
            {p.activeCol + 1 > 2 && p.activeCol + 1 <= 26 && (
              <button type="button" className="xs-menu-item" onClick={() => { p.onFreeze('cols', p.activeCol + 1); close() }}>
                Up to column {p.activeCol + 1}
              </button>
            )}
          </>
        )}
      </ToolbarMenu>
      <Btn title="Clear formatting (Ctrl+\)" disabled={ro} onClick={p.onClearFormat}><RemoveFormatting size={16} /></Btn>
    </div>
  )
}

import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react'
import { ListFilter } from 'lucide-react'
import type { CellFormat, SheetDto } from '../../../api/excelSheetTypes'
import { columnToLetters, normalizeRange, toA1, type CellRange } from '../../../lib/spreadsheet/address'
import { displayText } from '../../../lib/spreadsheet/formatValue'
import { isError, type Value } from '../../../lib/spreadsheet/formula'
import {
  buildOffsets,
  clamp,
  COL_HEADER_HEIGHT as CH,
  DEFAULT_COL_WIDTH,
  DEFAULT_ROW_HEIGHT,
  indexAt,
  MAX_COL_WIDTH,
  MAX_ROW_HEIGHT,
  MIN_COL_WIDTH,
  MIN_ROW_HEIGHT,
  ROW_HEADER_WIDTH as RH,
} from '../../../lib/spreadsheet/gridMetrics'
import { DEFAULT_CHIP_COLOR } from '../../../lib/spreadsheet/dropdownOps'
import { buildRowOffsets } from '../../../lib/spreadsheet/filterOps'
import { expandToMerges } from '../../../lib/spreadsheet/mergeOps'
import { columnIsFiltered, mergeAt, optionFor, rangesOverlap, ruleAt, ruleText } from '../../../lib/spreadsheet/sheetRules'
import type { SheetStore } from '../../../lib/spreadsheet/sheetStore'
import { isBlankCell, selectionRange, valueInputOf, type ClientCell, type Selection } from '../../../lib/spreadsheet/types'
import CellEditor from './CellEditor'

export interface EditState {
  row: number
  col: number
  text: string
  /** "enter": started by typing (arrows commit); "edit": F2/double-click (arrows move the caret). */
  mode: 'enter' | 'edit'
  source: 'grid' | 'bar'
}

export type ContextTarget =
  | { kind: 'cell'; row: number; col: number }
  | { kind: 'row'; index: number }
  | { kind: 'col'; index: number }

export interface SheetGridHandle {
  focus: () => void
  scrollToCell: (row: number, col: number) => void
  pageRows: () => number
  /** Viewport rectangle of a cell (the whole merge when it is merged). */
  cellRect: (row: number, col: number) => DOMRect | null
}

type GridSheet = Pick<
  SheetDto,
  'rowCount' | 'columnCount' | 'columnWidths' | 'rowHeights' | 'frozenRows' | 'frozenCols' | 'merges' | 'validations' | 'filter'
>

interface Props {
  sheet: GridSheet
  store: SheetStore
  tick: number
  selection: Selection
  onSelectionChange: (sel: Selection) => void
  editing: EditState | null
  onEditText: (text: string) => void
  onStartEdit: (row: number, col: number) => void
  onEditorKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void
  /** Formula reference picking; return true when the click was consumed. */
  onPickRef: (range: CellRange, phase: 'start' | 'move') => boolean
  /** Called before a click changes the selection (commits an in-progress edit). */
  onBeforeSelect: () => void
  copyRange: CellRange | null
  readOnly: boolean
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void
  onCopy: (e: ClipboardEvent<HTMLDivElement>) => void
  onCut: (e: ClipboardEvent<HTMLDivElement>) => void
  onPaste: (e: ClipboardEvent<HTMLDivElement>) => void
  onContextMenu: (x: number, y: number, target: ContextTarget) => void
  onResizeColumn: (col: number, width: number) => void
  onResizeRow: (row: number, height: number) => void
  onViewportRows: (r1: number, r2: number) => void
  onOpenDropdown: (row: number, col: number) => void
  /** Rows hidden by the filter (drawn with no height). */
  hiddenRows: ReadonlySet<number>
  onOpenFilter: (col: number, rect: DOMRect) => void
}

const NO_MERGES: CellRange[] = []
const NO_RULES: SheetDto['validations'] = []

type Hit =
  | { zone: 'corner' }
  | { zone: 'col'; col: number; resize: number | null }
  | { zone: 'row'; row: number; resize: number | null }
  | { zone: 'cell'; row: number; col: number }

type Drag =
  | { mode: 'cells'; anchor: { row: number; col: number } }
  | { mode: 'rows'; anchor: number }
  | { mode: 'cols'; anchor: number }
  | { mode: 'pick'; anchor: { row: number; col: number } }
  | { mode: 'resizeCol' | 'resizeRow'; index: number; startClient: number; startSize: number }

const OVERSCAN = 4
const RESIZE_GRIP = 4
const BORDER_WIDTH: Record<string, string> = { thin: '1px', medium: '2px', thick: '3px', dashed: '1px', dotted: '1px' }
const BORDER_STYLE: Record<string, string> = { thin: 'solid', medium: 'solid', thick: 'solid', dashed: 'dashed', dotted: 'dotted' }

function borderCss(line: { s: string; c?: string } | undefined): string | undefined {
  if (!line) return undefined
  return `${BORDER_WIDTH[line.s] ?? '1px'} ${BORDER_STYLE[line.s] ?? 'solid'} ${line.c ?? '#1f2937'}`
}

function justifyFor(format: CellFormat | null, value: Value, cell: ClientCell | undefined): CSSProperties['justifyContent'] {
  if (format?.ha === 'left') return 'flex-start'
  if (format?.ha === 'center') return 'center'
  if (format?.ha === 'right') return 'flex-end'
  if (format?.nf === 'text') return 'flex-start'
  if (isError(value) || typeof value === 'boolean') return 'center'
  if (typeof value === 'number' || cell?.type === 'date') return 'flex-end'
  return 'flex-start'
}

export function cellStyle(format: CellFormat | null, value: Value, cell: ClientCell | undefined): CSSProperties {
  const deco = [format?.u ? 'underline' : '', format?.s ? 'line-through' : ''].filter(Boolean).join(' ')
  return {
    fontWeight: format?.b ? 700 : undefined,
    fontStyle: format?.i ? 'italic' : undefined,
    textDecoration: deco || undefined,
    fontSize: format?.fs ? `${Math.round((format.fs * 4) / 3)}px` : undefined,
    color: format?.fc ?? (isError(value) ? '#b91c1c' : undefined),
    background: format?.bg,
    justifyContent: justifyFor(format, value, cell),
    alignItems: format?.va === 'top' ? 'flex-start' : format?.va === 'middle' ? 'center' : 'flex-end',
    whiteSpace: format?.wrap ? 'pre-wrap' : 'pre',
    borderTop: borderCss(format?.bd?.t),
    borderRight: borderCss(format?.bd?.r),
    borderBottom: borderCss(format?.bd?.b),
    borderLeft: borderCss(format?.bd?.l),
  }
}

const SheetGrid = forwardRef<SheetGridHandle, Props>(function SheetGrid(props, ref) {
  const {
    sheet, store, tick, selection, onSelectionChange, editing, onEditText, onStartEdit, onEditorKeyDown,
    onPickRef, onBeforeSelect, copyRange, readOnly, onKeyDown, onCopy, onCut, onPaste, onContextMenu,
    onResizeColumn, onResizeRow, onViewportRows, onOpenDropdown, hiddenRows, onOpenFilter,
  } = props
  const merges = sheet.merges ?? NO_MERGES
  const rules = sheet.validations ?? NO_RULES

  const scrollRef = useRef<HTMLDivElement>(null)
  const [view, setView] = useState({ top: 0, left: 0, width: 900, height: 500 })
  const [guide, setGuide] = useState<{ axis: 'col' | 'row'; pos: number; size: number } | null>(null)
  const [hoverCursor, setHoverCursor] = useState<string | undefined>(undefined)
  const dragRef = useRef<Drag | null>(null)
  const lastMouse = useRef({ x: 0, y: 0 })
  const rafRef = useRef<number | null>(null)
  /** Axes to scroll for the next focus change (-1 = leave that axis alone). */
  const scrollHint = useRef<{ row: number; col: number; scrollRow: number; scrollCol: number } | null>(null)

  const rowCount = sheet.rowCount
  const colCount = sheet.columnCount
  const colX = useMemo(() => buildOffsets(colCount, sheet.columnWidths, DEFAULT_COL_WIDTH), [colCount, sheet.columnWidths])
  const rowY = useMemo(
    () =>
      hiddenRows.size
        ? buildRowOffsets(rowCount, sheet.rowHeights, DEFAULT_ROW_HEIGHT, hiddenRows)
        : buildOffsets(rowCount, sheet.rowHeights, DEFAULT_ROW_HEIGHT),
    [hiddenRows, rowCount, sheet.rowHeights],
  )
  const filter = sheet.filter ?? null
  const filteredCols = useMemo(() => new Set((filter?.columns ?? []).filter(columnIsFiltered).map((c) => c.col)), [filter])
  const fr = clamp(sheet.frozenRows, 0, rowCount)
  const fc = clamp(sheet.frozenCols, 0, colCount)
  const FW = colX[fc]
  const FH = rowY[fr]
  const totalW = colX[colCount]
  const totalH = rowY[rowCount]
  const bodyW = Math.max(0, view.width - RH - FW)
  const bodyH = Math.max(0, view.height - CH - FH)

  const r0 = Math.max(fr, indexAt(rowY, FH + view.top) - OVERSCAN)
  const r1 = Math.min(rowCount - 1, indexAt(rowY, FH + view.top + bodyH) + OVERSCAN)
  const c0 = Math.max(fc, indexAt(colX, FW + view.left) - OVERSCAN)
  const c1 = Math.min(colCount - 1, indexAt(colX, FW + view.left + bodyW) + OVERSCAN)

  useLayoutEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const sync = () => setView((v) => ({ ...v, width: el.clientWidth, height: el.clientHeight }))
    sync()
    const ro = new ResizeObserver(sync)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    onViewportRows(r0, r1)
  }, [r0, r1, onViewportRows])

  const onScroll = () => {
    if (rafRef.current !== null) return
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null
      const el = scrollRef.current
      if (el) setView((v) => ({ ...v, top: el.scrollTop, left: el.scrollLeft }))
    })
  }

  const scrollToCell = useCallback(
    (row: number, col: number) => {
      const el = scrollRef.current
      if (!el) return
      const bh = Math.max(0, el.clientHeight - CH - FH)
      const bw = Math.max(0, el.clientWidth - RH - FW)
      if (row >= fr && row < rowCount) {
        const top = rowY[row] - FH
        const bottom = rowY[row + 1] - FH
        if (top < el.scrollTop) el.scrollTop = top
        else if (bottom > el.scrollTop + bh) el.scrollTop = bottom - bh
      }
      if (col >= fc && col < colCount) {
        const left = colX[col] - FW
        const right = colX[col + 1] - FW
        if (left < el.scrollLeft) el.scrollLeft = left
        else if (right > el.scrollLeft + bw) el.scrollLeft = right - bw
      }
    },
    [FH, FW, colCount, colX, fc, fr, rowCount, rowY],
  )

  const cellRect = useCallback(
    (row: number, col: number) => {
      const el = scrollRef.current
      if (!el) return null
      const m = mergeAt(merges, row, col) ?? { r1: row, c1: col, r2: row, c2: col }
      const rect = el.getBoundingClientRect()
      const left = rect.left + RH + colX[m.c1] - (m.c1 < fc ? 0 : el.scrollLeft)
      const top = rect.top + CH + rowY[m.r1] - (m.r1 < fr ? 0 : el.scrollTop)
      return new DOMRect(left, top, colX[m.c2 + 1] - colX[m.c1], rowY[m.r2 + 1] - rowY[m.r1])
    },
    [colX, fc, fr, merges, rowY],
  )

  useImperativeHandle(
    ref,
    () => ({
      focus: () => scrollRef.current?.focus({ preventScroll: true }),
      scrollToCell,
      pageRows: () => Math.max(1, Math.floor(bodyH / DEFAULT_ROW_HEIGHT) - 1),
      cellRect,
    }),
    [bodyH, cellRect, scrollToCell],
  )

  const lastFocus = useRef<string | null>(null)
  useEffect(() => {
    const { row, col } = selection.focus
    const key = `${row}:${col}`
    if (lastFocus.current === key) return
    lastFocus.current = key
    const hint = scrollHint.current
    scrollHint.current = null
    if (hint && hint.row === row && hint.col === col) {
      scrollToCell(hint.scrollRow, hint.scrollCol)
      return
    }
    const { anchor } = selection
    const wholeSheet =
      Math.min(anchor.row, row) === 0 && Math.max(anchor.row, row) === rowCount - 1 &&
      Math.min(anchor.col, col) === 0 && Math.max(anchor.col, col) === colCount - 1
    if (!wholeSheet) scrollToCell(row, col)
  }, [selection, colCount, rowCount, scrollToCell])

  /** Selects whole rows/columns without scrolling to the far end of them. */
  const selectHeaders = useCallback(
    (sel: Selection, scrollRow: number, scrollCol: number) => {
      scrollHint.current = { row: sel.focus.row, col: sel.focus.col, scrollRow, scrollCol }
      onSelectionChange(sel)
    },
    [onSelectionChange],
  )

  // ---- hit testing -----------------------------------------------------------

  const hitTest = useCallback(
    (clientX: number, clientY: number, clampToView = false): Hit | null => {
      const el = scrollRef.current
      if (!el) return null
      const rect = el.getBoundingClientRect()
      let x = clientX - rect.left
      let y = clientY - rect.top
      if (clampToView) {
        x = clamp(x, RH + 1, el.clientWidth - 1)
        y = clamp(y, CH + 1, el.clientHeight - 1)
      } else if (x < 0 || y < 0 || x > el.clientWidth || y > el.clientHeight) {
        return null
      }
      const contentX = x < RH + FW ? x - RH : FW + el.scrollLeft + (x - RH - FW)
      const contentY = y < CH + FH ? y - CH : FH + el.scrollTop + (y - CH - FH)
      if (x < RH && y < CH) return { zone: 'corner' }
      if (y < CH) {
        const col = indexAt(colX, contentX)
        let resize: number | null = null
        if (colX[col + 1] - contentX <= RESIZE_GRIP) resize = col
        else if (contentX - colX[col] <= RESIZE_GRIP && col > 0) resize = col - 1
        return { zone: 'col', col, resize }
      }
      if (x < RH) {
        const row = indexAt(rowY, contentY)
        let resize: number | null = null
        if (rowY[row + 1] - contentY <= RESIZE_GRIP) resize = row
        else if (contentY - rowY[row] <= RESIZE_GRIP && row > 0) {
          let prev = row - 1
          while (prev > 0 && rowY[prev + 1] === rowY[prev]) prev--
          resize = prev
        }
        return { zone: 'row', row, resize }
      }
      return { zone: 'cell', row: indexAt(rowY, contentY), col: indexAt(colX, contentX) }
    },
    [FH, FW, colX, rowY],
  )

  // ---- mouse -----------------------------------------------------------------

  const applyDrag = useCallback(
    (clientX: number, clientY: number) => {
      const d = dragRef.current
      if (!d) return
      if (d.mode === 'resizeCol' || d.mode === 'resizeRow') {
        const isCol = d.mode === 'resizeCol'
        const delta = (isCol ? clientX : clientY) - d.startClient
        const size = clamp(
          Math.round(d.startSize + delta),
          isCol ? MIN_COL_WIDTH : MIN_ROW_HEIGHT,
          isCol ? MAX_COL_WIDTH : MAX_ROW_HEIGHT,
        )
        const start = isCol ? colX[d.index] : rowY[d.index]
        setGuide({ axis: isCol ? 'col' : 'row', pos: start + size, size })
        return
      }
      const hit = hitTest(clientX, clientY, true)
      if (!hit || hit.zone !== 'cell') return
      if (d.mode === 'cells') {
        onSelectionChange({ anchor: d.anchor, focus: { row: hit.row, col: hit.col } })
      } else if (d.mode === 'pick') {
        onPickRef(normalizeRange({ r1: d.anchor.row, c1: d.anchor.col, r2: hit.row, c2: hit.col }), 'move')
      } else if (d.mode === 'rows') {
        selectHeaders({ anchor: { row: d.anchor, col: 0 }, focus: { row: hit.row, col: colCount - 1 } }, hit.row, -1)
      } else if (d.mode === 'cols') {
        selectHeaders({ anchor: { row: 0, col: d.anchor }, focus: { row: rowCount - 1, col: hit.col } }, -1, hit.col)
      }
    },
    [colCount, colX, hitTest, onPickRef, onSelectionChange, rowCount, rowY, selectHeaders],
  )

  useEffect(() => {
    let autoScroll: number | null = null
    const tickScroll = () => {
      const el = scrollRef.current
      const d = dragRef.current
      if (!el || !d || d.mode === 'resizeCol' || d.mode === 'resizeRow') {
        autoScroll = null
        return
      }
      const rect = el.getBoundingClientRect()
      const { x, y } = lastMouse.current
      let dx = 0
      let dy = 0
      if (x > rect.left + el.clientWidth) dx = 24
      else if (x < rect.left + RH + FW && d.mode !== 'rows') dx = -24
      if (y > rect.top + el.clientHeight) dy = 24
      else if (y < rect.top + CH + FH && d.mode !== 'cols') dy = -24
      if (dx || dy) {
        el.scrollLeft += dx
        el.scrollTop += dy
        applyDrag(x, y)
      }
      autoScroll = requestAnimationFrame(tickScroll)
    }
    const onMove = (e: MouseEvent) => {
      if (!dragRef.current) return
      lastMouse.current = { x: e.clientX, y: e.clientY }
      applyDrag(e.clientX, e.clientY)
      if (autoScroll === null) autoScroll = requestAnimationFrame(tickScroll)
    }
    const onUp = (e: MouseEvent) => {
      const d = dragRef.current
      dragRef.current = null
      if (autoScroll !== null) cancelAnimationFrame(autoScroll)
      autoScroll = null
      if (d && (d.mode === 'resizeCol' || d.mode === 'resizeRow')) {
        const isCol = d.mode === 'resizeCol'
        const delta = (isCol ? e.clientX : e.clientY) - d.startClient
        const size = clamp(
          Math.round(d.startSize + delta),
          isCol ? MIN_COL_WIDTH : MIN_ROW_HEIGHT,
          isCol ? MAX_COL_WIDTH : MAX_ROW_HEIGHT,
        )
        setGuide(null)
        if (size !== d.startSize) (isCol ? onResizeColumn : onResizeRow)(d.index, size)
      }
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
      if (autoScroll !== null) cancelAnimationFrame(autoScroll)
    }
  }, [FH, FW, applyDrag, onResizeColumn, onResizeRow])

  const onMouseDown = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if ((e.target as HTMLElement).closest('.xs-editor-input')) return
    const filterBtn = (e.target as HTMLElement).closest<HTMLElement>('.xs-filter-btn')
    if (filterBtn) {
      e.preventDefault()
      onBeforeSelect()
      onOpenFilter(Number(filterBtn.dataset.col), filterBtn.getBoundingClientRect())
      return
    }
    const hit = hitTest(e.clientX, e.clientY)
    if (!hit) return
    e.preventDefault()
    lastMouse.current = { x: e.clientX, y: e.clientY }

    if (hit.zone === 'cell' && editing && !(hit.row === editing.row && hit.col === editing.col)) {
      const range = { r1: hit.row, c1: hit.col, r2: hit.row, c2: hit.col }
      if (onPickRef(range, 'start')) {
        dragRef.current = { mode: 'pick', anchor: { row: hit.row, col: hit.col } }
        return
      }
    }
    if (hit.zone === 'cell' && editing && hit.row === editing.row && hit.col === editing.col) return

    onBeforeSelect()
    scrollRef.current?.focus({ preventScroll: true })

    if ((hit.zone === 'col' || hit.zone === 'row') && hit.resize !== null && !readOnly) {
      const isCol = hit.zone === 'col'
      const offsets = isCol ? colX : rowY
      dragRef.current = {
        mode: isCol ? 'resizeCol' : 'resizeRow',
        index: hit.resize,
        startClient: isCol ? e.clientX : e.clientY,
        startSize: offsets[hit.resize + 1] - offsets[hit.resize],
      }
      setGuide({ axis: isCol ? 'col' : 'row', pos: offsets[hit.resize + 1], size: offsets[hit.resize + 1] - offsets[hit.resize] })
      return
    }

    if (hit.zone === 'corner') {
      selectHeaders({ anchor: { row: 0, col: 0 }, focus: { row: rowCount - 1, col: colCount - 1 } }, -1, -1)
    } else if (hit.zone === 'col') {
      const anchorCol = e.shiftKey ? selection.anchor.col : hit.col
      selectHeaders({ anchor: { row: 0, col: anchorCol }, focus: { row: rowCount - 1, col: hit.col } }, -1, hit.col)
      dragRef.current = { mode: 'cols', anchor: anchorCol }
    } else if (hit.zone === 'row') {
      const anchorRow = e.shiftKey ? selection.anchor.row : hit.row
      selectHeaders({ anchor: { row: anchorRow, col: 0 }, focus: { row: hit.row, col: colCount - 1 } }, hit.row, -1)
      dragRef.current = { mode: 'rows', anchor: anchorRow }
    } else {
      const dd = (e.target as HTMLElement).closest<HTMLElement>('.xs-dd-hit')
      if (dd && !readOnly && !e.shiftKey) {
        const at = { row: Number(dd.dataset.row), col: Number(dd.dataset.col) }
        onSelectionChange({ anchor: at, focus: at })
        onOpenDropdown(at.row, at.col)
        return
      }
      const anchor = e.shiftKey ? selection.anchor : { row: hit.row, col: hit.col }
      onSelectionChange({ anchor, focus: { row: hit.row, col: hit.col } })
      dragRef.current = { mode: 'cells', anchor }
    }
  }

  const onMouseMoveHover = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (dragRef.current) return
    const hit = hitTest(e.clientX, e.clientY)
    const next =
      hit && !readOnly && hit.zone === 'col' && hit.resize !== null
        ? 'col-resize'
        : hit && !readOnly && hit.zone === 'row' && hit.resize !== null
          ? 'row-resize'
          : undefined
    if (next !== hoverCursor) setHoverCursor(next)
  }

  const onDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.xs-editor-input, .xs-filter-btn')) return
    const hit = hitTest(e.clientX, e.clientY)
    if (hit?.zone === 'cell' && !readOnly) onStartEdit(hit.row, hit.col)
  }

  const onContextMenuEvt = (e: ReactMouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.xs-editor-input')) return
    const hit = hitTest(e.clientX, e.clientY)
    if (!hit || hit.zone === 'corner') return
    e.preventDefault()
    const range = expandToMerges(selectionRange(selection), merges)
    if (hit.zone === 'cell') {
      const inside = hit.row >= range.r1 && hit.row <= range.r2 && hit.col >= range.c1 && hit.col <= range.c2
      if (!inside) onSelectionChange({ anchor: { row: hit.row, col: hit.col }, focus: { row: hit.row, col: hit.col } })
      onContextMenu(e.clientX, e.clientY, { kind: 'cell', row: hit.row, col: hit.col })
    } else if (hit.zone === 'row') {
      const whole = range.c1 === 0 && range.c2 === colCount - 1 && hit.row >= range.r1 && hit.row <= range.r2
      if (!whole) onSelectionChange({ anchor: { row: hit.row, col: 0 }, focus: { row: hit.row, col: colCount - 1 } })
      onContextMenu(e.clientX, e.clientY, { kind: 'row', index: hit.row })
    } else {
      const whole = range.r1 === 0 && range.r2 === rowCount - 1 && hit.col >= range.c1 && hit.col <= range.c2
      if (!whole) onSelectionChange({ anchor: { row: 0, col: hit.col }, focus: { row: rowCount - 1, col: hit.col } })
      onContextMenu(e.clientX, e.clientY, { kind: 'col', index: hit.col })
    }
  }

  // ---- rendering -------------------------------------------------------------

  const sel = expandToMerges(selectionRange(selection), merges)
  void tick

  const cellContent = (r: number, c: number, text: string, cell: ClientCell | undefined, rule: SheetDto['validations'][number] | undefined) => {
    if (!rule) return <span className="xs-cell__text">{text}</span>
    const t = ruleText(valueInputOf(cell))
    const option = t ? optionFor(rule, t) : undefined
    const hit = readOnly ? '' : ' xs-dd-hit'
    if (option) {
      return (
        <span className={`xs-chip${hit}`} data-row={r} data-col={c} style={{ background: option.color ?? DEFAULT_CHIP_COLOR }}>
          <span className="xs-chip__text">{text}</span>
          {!readOnly && <span className="xs-chip__caret" aria-hidden />}
        </span>
      )
    }
    return (
      <>
        <span className="xs-cell__text xs-cell__text--dd">{text}</span>
        {!readOnly && <span className="xs-dd-arrow xs-dd-hit" data-row={r} data-col={c} title="Open dropdown" />}
        {t && <span className="xs-invalid-mark" title="This value is not in the dropdown list" />}
      </>
    )
  }

  const quadrant = (rowsFrom: number, rowsTo: number, colsFrom: number, colsTo: number, originX: number, originY: number) => {
    const nodes: ReactNode[] = []
    if (rowsFrom > rowsTo || colsFrom > colsTo) return nodes
    const left = colX[colsFrom] - originX
    const top = rowY[rowsFrom] - originY
    const width = colX[colsTo + 1] - colX[colsFrom]
    const height = rowY[rowsTo + 1] - rowY[rowsFrom]
    for (let r = rowsFrom; r <= rowsTo; r++) {
      if (rowY[r + 1] === rowY[r]) continue
      nodes.push(<div key={`h${r}`} className="xs-gl xs-gl--h" style={{ top: rowY[r + 1] - originY - 1, left, width }} />)
    }
    for (let c = colsFrom; c <= colsTo; c++) {
      nodes.push(<div key={`v${c}`} className="xs-gl xs-gl--v" style={{ left: colX[c + 1] - originX - 1, top, height }} />)
    }

    const win = { r1: rowsFrom, c1: colsFrom, r2: rowsTo, c2: colsTo }
    const qMerges = merges.length ? merges.filter((m) => rangesOverlap(m, win)) : NO_MERGES
    const qRules = rules.length ? rules.filter((v) => rangesOverlap(v.range, win)) : NO_RULES
    const blocked = (r: number, c: number) =>
      !isBlankCell(store.get(r, c)) || (qMerges.length > 0 && !!mergeAt(qMerges, r, c)) || (qRules.length > 0 && !!ruleAt(qRules, r, c))

    const drawCell = (r: number, c: number, cellW: number, cellH: number, merged: boolean) => {
      const cell = store.get(r, c)
      const rule = qRules.length ? ruleAt(qRules, r, c) : undefined
      const isEditing = !!editing && editing.row === r && editing.col === c
      if (!merged && (isEditing || (isBlankCell(cell) && !rule))) return
      const value = store.computed(r, c)
      const text = isEditing ? '' : displayText(value, cell)
      const style = cellStyle(cell?.format ?? null, value, cell)
      const pos = { left: colX[c] - originX, top: rowY[r] - originY }
      if (merged) {
        nodes.push(
          <div
            key={`m${r}:${c}`}
            className="xs-cell xs-merge"
            style={{ ...style, ...pos, width: cellW - 1, height: cellH - 1, background: style.background ?? '#fff' }}
          >
            {!isEditing && cellContent(r, c, text, cell, rule)}
          </div>,
        )
        return
      }
      let overflowW = cellW
      if (!rule && text && style.justifyContent === 'flex-start' && !cell!.format?.wrap && !cell!.format?.bg) {
        let k = c + 1
        while (k <= colsTo && k < c + 12 && !blocked(r, k)) {
          overflowW += colX[k + 1] - colX[k]
          k++
        }
      }
      nodes.push(
        <div
          key={`c${r}:${c}`}
          className={`xs-cell${overflowW > cellW ? ' xs-cell--overflow' : ''}`}
          style={{ ...style, ...pos, width: cellW, height: cellH }}
        >
          {rule ? cellContent(r, c, text, cell, rule) : (
            <span className="xs-cell__text" style={overflowW > cellW ? { maxWidth: overflowW - 6 } : undefined}>{text}</span>
          )}
        </div>,
      )
    }

    for (const m of qMerges) {
      const h = rowY[m.r2 + 1] - rowY[m.r1]
      if (h > 0) drawCell(m.r1, m.c1, colX[m.c2 + 1] - colX[m.c1], h, true)
    }
    for (let r = rowsFrom; r <= rowsTo; r++) {
      if (rowY[r + 1] === rowY[r]) continue
      for (let c = colsFrom; c <= colsTo; c++) {
        if (qMerges.length && mergeAt(qMerges, r, c)) continue
        drawCell(r, c, colX[c + 1] - colX[c], rowY[r + 1] - rowY[r], false)
      }
    }
    const overlay = (range: CellRange, className: string, key: string) => {
      const ir1 = Math.max(range.r1, rowsFrom)
      const ir2 = Math.min(range.r2, rowsTo)
      const ic1 = Math.max(range.c1, colsFrom)
      const ic2 = Math.min(range.c2, colsTo)
      if (ir1 > ir2 || ic1 > ic2) return
      nodes.push(
        <div
          key={key}
          className={className}
          style={{
            left: colX[ic1] - originX,
            top: rowY[ir1] - originY,
            width: colX[ic2 + 1] - colX[ic1],
            height: rowY[ir2 + 1] - rowY[ir1],
          }}
        />,
      )
    }
    if (filter) {
      overlay(filter.range, 'xs-filter-range', 'filter')
      const hr = filter.range.r1
      if (hr >= rowsFrom && hr <= rowsTo && rowY[hr + 1] > rowY[hr]) {
        for (let c = Math.max(filter.range.c1, colsFrom); c <= Math.min(filter.range.c2, colsTo); c++) {
          const active = filteredCols.has(c)
          const letters = columnToLetters(c)
          nodes.push(
            <button
              key={`f${c}`}
              type="button"
              tabIndex={-1}
              className={`xs-filter-btn${active ? ' is-active' : ''}`}
              data-col={c}
              style={{ left: colX[c + 1] - originX - 19, top: rowY[hr + 1] - originY - 19 }}
              title={active ? `Column ${letters} is filtered` : `Filter column ${letters}`}
              aria-label={active ? `Change filter for column ${letters}` : `Filter column ${letters}`}
            >
              <ListFilter size={12} aria-hidden />
            </button>,
          )
        }
      }
    }
    const { row: ar, col: ac } = selection.anchor
    const activeBox = mergeAt(merges, ar, ac) ?? { r1: ar, c1: ac, r2: ar, c2: ac }
    const multi = sel.r1 !== activeBox.r1 || sel.r2 !== activeBox.r2 || sel.c1 !== activeBox.c1 || sel.c2 !== activeBox.c2
    if (multi) overlay(sel, 'xs-sel', 'sel')
    overlay(activeBox, 'xs-active', 'active')
    if (copyRange) overlay(copyRange, 'xs-copy', 'copy')
    if (editing) {
      const { row, col } = editing
      const box = mergeAt(qMerges, row, col) ?? { r1: row, c1: col, r2: row, c2: col }
      if (rangesOverlap(box, win)) {
        const cell = store.get(row, col)
        nodes.push(
          <CellEditor
            key="editor"
            text={editing.text}
            autoFocus={editing.source === 'grid'}
            left={colX[col] - originX}
            top={rowY[row] - originY}
            minWidth={colX[box.c2 + 1] - colX[col]}
            minHeight={rowY[box.r2 + 1] - rowY[row]}
            format={cell?.format ?? null}
            onChange={onEditText}
            onKeyDown={onEditorKeyDown}
          />,
        )
      }
    }
    return nodes
  }

  const colHeaders = (from: number, to: number, originX: number) => {
    const nodes: ReactNode[] = []
    for (let c = from; c <= to; c++) {
      const selected = c >= sel.c1 && c <= sel.c2
      const whole = selected && sel.r1 === 0 && sel.r2 === rowCount - 1
      nodes.push(
        <div
          key={c}
          className={`xs-colhead${selected ? ' is-selected' : ''}${whole ? ' is-whole' : ''}`}
          style={{ left: colX[c] - originX, width: colX[c + 1] - colX[c] }}
          role="columnheader"
        >
          {columnToLetters(c)}
        </div>,
      )
    }
    return nodes
  }

  const rowHeaders = (from: number, to: number, originY: number) => {
    const nodes: ReactNode[] = []
    for (let r = from; r <= to; r++) {
      if (rowY[r + 1] === rowY[r]) continue
      const selected = r >= sel.r1 && r <= sel.r2
      const whole = selected && sel.c1 === 0 && sel.c2 === colCount - 1
      nodes.push(
        <div
          key={r}
          className={`xs-rowhead${selected ? ' is-selected' : ''}${whole ? ' is-whole' : ''}`}
          style={{ top: rowY[r] - originY, height: rowY[r + 1] - rowY[r] }}
          role="rowheader"
        >
          {r + 1}
        </div>,
      )
    }
    return nodes
  }

  const { row: ar, col: ac } = selection.anchor
  const liveText = `${toA1(ar, ac)} ${displayText(store.computed(ar, ac), store.get(ar, ac))}`

  const guideStyle: CSSProperties | undefined = guide
    ? guide.axis === 'col'
      ? { left: RH + (guide.pos <= FW ? guide.pos : guide.pos - FW - view.left + FW) - 1, top: 0, bottom: 0, width: 2 }
      : { top: CH + (guide.pos <= FH ? guide.pos : guide.pos - FH - view.top + FH) - 1, left: 0, right: 0, height: 2 }
    : undefined

  return (
    <div className="xs-grid-wrap">
      <div
        ref={scrollRef}
        className="xs-grid"
        tabIndex={0}
        role="grid"
        aria-label="Spreadsheet grid"
        aria-rowcount={rowCount}
        aria-colcount={colCount}
        aria-readonly={readOnly}
        style={{ cursor: hoverCursor }}
        onScroll={onScroll}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMoveHover}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenuEvt}
        onKeyDown={(e) => {
          if (e.target === scrollRef.current) onKeyDown(e)
        }}
        onCopy={(e) => {
          if (e.target === scrollRef.current) onCopy(e)
        }}
        onCut={(e) => {
          if (e.target === scrollRef.current) onCut(e)
        }}
        onPaste={(e) => {
          if (e.target === scrollRef.current) onPaste(e)
        }}
      >
        <div className="xs-canvas" style={{ width: RH + totalW, height: CH + totalH }}>
          <div className="xs-strip xs-strip--head" style={{ height: CH, width: RH + totalW }}>
            <div className="xs-corner" style={{ width: RH, height: CH }} title="Select all" />
            <div className="xs-seg xs-seg--frozen xs-seg--head" style={{ width: FW, height: CH }}>
              {colHeaders(0, fc - 1, 0)}
            </div>
            <div className="xs-seg xs-seg--head" style={{ width: totalW - FW, height: CH }}>
              {colHeaders(c0, c1, FW)}
            </div>
          </div>

          {fr > 0 && (
            <div className="xs-strip xs-strip--frozen-rows" style={{ height: FH, width: RH + totalW, top: CH }}>
              <div className="xs-rowheads" style={{ width: RH, height: FH }}>
                {rowHeaders(0, fr - 1, 0)}
              </div>
              <div className="xs-seg xs-seg--frozen xs-seg--pane" style={{ width: FW, height: FH }}>
                {quadrant(0, fr - 1, 0, fc - 1, 0, 0)}
              </div>
              <div className="xs-seg xs-seg--pane" style={{ width: totalW - FW, height: FH }}>
                {quadrant(0, fr - 1, c0, c1, FW, 0)}
              </div>
            </div>
          )}

          <div className="xs-strip" style={{ height: totalH - FH, width: RH + totalW }}>
            <div className="xs-rowheads" style={{ width: RH, height: totalH - FH }}>
              {rowHeaders(r0, r1, FH)}
            </div>
            <div className="xs-seg xs-seg--frozen" style={{ width: FW, height: totalH - FH }}>
              {quadrant(r0, r1, 0, fc - 1, 0, FH)}
            </div>
            <div className="xs-seg" style={{ width: totalW - FW, height: totalH - FH }}>
              {quadrant(r0, r1, c0, c1, FW, FH)}
            </div>
          </div>
        </div>
      </div>
      {guide && <div className={`xs-resize-guide xs-resize-guide--${guide.axis}`} style={guideStyle} aria-hidden />}
      {guide && (
        <div className="xs-resize-tip" style={guide.axis === 'col' ? { left: (guideStyle?.left as number) + 6, top: 4 } : { top: (guideStyle?.top as number) + 6, left: 4 }}>
          {guide.size}px
        </div>
      )}
      <div className="xs-sr-only" aria-live="polite">{liveText}</div>
    </div>
  )
})

export default SheetGrid

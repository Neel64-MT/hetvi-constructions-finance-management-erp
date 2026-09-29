import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react'
import ConfirmDialog from '../../../components/ConfirmDialog'
import { useToast } from '../../../components/Toast'
import type {
  BatchResult,
  CellFormat,
  ChangesResult,
  DropdownRule,
  SheetDto,
  SheetFilter,
  UpdateSheetBody,
} from '../../../api/excelSheetTypes'
import {
  changeStructure,
  clearCells,
  spreadsheetConflictOf,
  updateSheet,
} from '../../../api/resources/excelSheets'
import { messageFromApi } from '../../../lib/apiErrors'
import { columnToLetters, parseRange, rangeCellCount, rangeToA1, toA1, type CellRange } from '../../../lib/spreadsheet/address'
import type { ChangeQueue, PendingEdit } from '../../../lib/spreadsheet/changeQueue'
import { displayText, editText, parseInput } from '../../../lib/spreadsheet/formatValue'
import { defaultDecimals, patchFormat, sameFormat, withBorders, type BorderMode } from '../../../lib/spreadsheet/formatOps'
import { MAX_FORMULA_LENGTH } from '../../../lib/spreadsheet/formula'
import { clamp } from '../../../lib/spreadsheet/gridMetrics'
import type { CellSnapshot, HistoryChange } from '../../../lib/spreadsheet/history'
import { checkRuleValue, clearRules, newRuleId, optionValue, upsertRule } from '../../../lib/spreadsheet/dropdownOps'
import {
  anyHiddenIn,
  chooseValues,
  detectRegion,
  distinctValues,
  hasActiveColumns,
  hiddenRowsFor,
  listedValueCount,
  NO_HIDDEN_ROWS,
  visibleRow,
  withColumn,
  type FilterValue,
} from '../../../lib/spreadsheet/filterOps'
import {
  applyMerge,
  crossesFrozen,
  expandToMerges,
  isCovered,
  mergePieces,
  removeMerges,
  snapSelection,
  stepOver,
  type MergeMode,
} from '../../../lib/spreadsheet/mergeOps'
import {
  mergeAt,
  optionFor,
  rangeArea,
  rangesOverlap,
  ruleAt,
  ruleText,
  sameRange,
  FILTER_LIMITS,
  SHEET_RULE_LIMITS,
  type DropdownOption,
} from '../../../lib/spreadsheet/sheetRules'
import {
  cellKey,
  cleanFormat,
  inRange,
  selectionRange,
  valueInputOf,
  type Selection,
} from '../../../lib/spreadsheet/types'
import { uuid } from '../../../lib/spreadsheet/uuid'
import { useAutosave, type CellConflict, type SaveStatus } from '../hooks/useAutosave'
import { useClipboard } from '../hooks/useClipboard'
import { useGridKeyboard } from '../hooks/useGridKeyboard'
import { blockRowsFor, useSheetData } from '../hooks/useSheetData'
import { useUndoRedo } from '../hooks/useUndoRedo'
import ConflictBanner from './ConflictBanner'
import DropdownDialog, { type DropdownDraft } from './DropdownDialog'
import DropdownPicker from './DropdownPicker'
import FilterMenu, { type FilterChoice } from './FilterMenu'
import FormulaBar from './FormulaBar'
import GridContextMenu, { type MenuEntry } from './GridContextMenu'
import SheetGrid, { type ContextTarget, type EditState, type SheetGridHandle } from './SheetGrid'
import SheetToolbar from './SheetToolbar'

export interface WorkspaceHandle {
  flush: () => Promise<boolean>
}

interface Props {
  spreadsheetId: string
  sheet: SheetDto
  canEdit: boolean
  onSheetChange: (sheet: SheetDto) => void
  onStatus: (status: SaveStatus, retryAt: number | null) => void
  /** Re-fetches the spreadsheet; resolves with the fresh copy of this sheet. */
  onReloadSpreadsheet: () => Promise<SheetDto | null>
  onLostAccess: (message: string) => void
}

const MAX_ROWS = 50_000
const MAX_COLS = 500
const MAX_TEXT_LENGTH = 32_767
const MAX_FORMAT_CELLS = 20_000
const MAX_STATS_CELLS = 20_000

const MAX_DROPDOWN_SEED = 50

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const single = (row: number, col: number): Selection => ({ anchor: { row, col }, focus: { row, col } })
const NO_MERGES: CellRange[] = []
const NO_RULES: DropdownRule[] = []

const SheetWorkspace = forwardRef<WorkspaceHandle, Props>(function SheetWorkspace(
  { spreadsheetId, sheet, canEdit, onSheetChange, onStatus, onReloadSpreadsheet, onLostAccess },
  ref,
) {
  const { toast } = useToast()
  const gridRef = useRef<SheetGridHandle>(null)
  const sheetRef = useRef(sheet)
  sheetRef.current = sheet
  const [selection, setRawSelection] = useState<Selection>(single(0, 0))
  const [editing, setEditing] = useState<EditState | null>(null)
  const [conflict, setConflict] = useState<CellConflict | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; target: ContextTarget } | null>(null)
  const [lostAccess, setLostAccess] = useState(false)
  const [mergeConfirm, setMergeConfirm] = useState<{ range: CellRange; mode: MergeMode; clear: PendingEdit[] } | null>(null)
  const [ddDialog, setDdDialog] = useState<{ rangeText: string; rule?: DropdownRule; seed: string[] } | null>(null)
  const [picker, setPicker] = useState<{ row: number; col: number; rect: DOMRect } | null>(null)
  const [hiddenRows, setHiddenRows] = useState<ReadonlySet<number>>(NO_HIDDEN_ROWS)
  const [filterMenu, setFilterMenu] = useState<{ col: number; rect: DOMRect; values: FilterValue[] } | null>(null)
  const merges = sheet.merges ?? NO_MERGES
  const rules = sheet.validations ?? NO_RULES
  const selRange = useMemo(() => expandToMerges(selectionRange(selection), merges), [selection, merges])

  /** Selection setter that keeps the anchor on the top-left cell of a merge. */
  const setSelection = useCallback((next: Selection | ((s: Selection) => Selection)) => {
    setRawSelection((s) => snapSelection(typeof next === 'function' ? next(s) : next, sheetRef.current.merges ?? NO_MERGES))
  }, [])

  useEffect(() => {
    setRawSelection((s) => snapSelection(s, merges))
  }, [merges])
  const queueRef = useRef<ChangeQueue | null>(null)
  const conflictKeys = useRef(new Set<string>())
  const pickRef = useRef<{ pos: number; len: number } | null>(null)
  const metaChain = useRef<Promise<void>>(Promise.resolve())
  const viewportRows = useRef({ r1: 0, r2: 60 })
  const readOnly = !canEdit || lostAccess

  // ---- remote change handlers (declared before hooks that call them) -------

  const handlers = useRef({
    remoteSheet: (_res: ChangesResult) => {},
    remoteStructure: () => {},
  })

  const data = useSheetData({
    spreadsheetId,
    sheet,
    isLocal: (r, c) => !!queueRef.current?.has(r, c) || conflictKeys.current.has(cellKey(r, c)),
    onRemoteSheetChange: (res) => handlers.current.remoteSheet(res),
    onRemoteStructureChange: () => handlers.current.remoteStructure(),
  })
  const { store, tick, revisionRef, structureVersionRef } = data

  const autosave = useAutosave({
    spreadsheetId,
    sheetId: sheet.id,
    store,
    revisionRef,
    structureVersionRef,
    onSaved: (res: BatchResult) => {
      const s = sheetRef.current
      if (res.rowCount > s.rowCount || res.columnCount > s.columnCount) {
        onSheetChange({ ...s, rowCount: Math.max(s.rowCount, res.rowCount), columnCount: Math.max(s.columnCount, res.columnCount) })
      }
      if (res.resync) void data.reloadLoaded()
      if (res.revision > revisionRef.current) void data.poll()
    },
    onConflict: (c) => {
      for (const m of c.mine) conflictKeys.current.add(cellKey(m.row, m.col))
      setConflict((prev) => (prev ? { mine: [...prev.mine, ...c.mine], theirs: [...prev.theirs, ...c.theirs] } : c))
    },
    onStructureConflict: () => handlers.current.remoteStructure(),
    onFatal: (message) => {
      setLostAccess(true)
      setEditing(null)
      onLostAccess(message)
    },
    onRejected: (message) => toast(message, 'error'),
  })
  queueRef.current = autosave.queue
  const undo = useUndoRedo()

  useEffect(() => {
    onStatus(autosave.status, autosave.retryAt)
  }, [autosave.status, autosave.retryAt, onStatus])

  useImperativeHandle(ref, () => ({ flush: autosave.flush }), [autosave.flush])

  const reloadFromServer = useCallback(
    async (message?: string) => {
      if (message) toast(message, 'info')
      const hadPending = !autosave.queue.idle
      autosave.queue.clear()
      conflictKeys.current.clear()
      setConflict(null)
      setEditing(null)
      undo.clear()
      const fresh = await onReloadSpreadsheet()
      if (!fresh) return
      if (hadPending) toast('Some unsaved edits could not be applied because the sheet layout changed.', 'warning')
      setSelection((s) => single(clamp(s.anchor.row, 0, fresh.rowCount - 1), clamp(s.anchor.col, 0, fresh.columnCount - 1)))
      await data.resetAndLoad(viewportRows.current.r1, viewportRows.current.r2, fresh)
    },
    [autosave.queue, data, onReloadSpreadsheet, toast, undo],
  )

  handlers.current = {
    remoteSheet: (res) => {
      const s = sheetRef.current
      if (res.version !== s.version) void onReloadSpreadsheet()
      else onSheetChange({ ...s, rowCount: res.rowCount, columnCount: res.columnCount })
    },
    remoteStructure: () => void reloadFromServer('Rows or columns were changed by someone else. The sheet was reloaded.'),
  }

  // ---- editing primitives ----------------------------------------------------

  const snapshot = useCallback(
    (row: number, col: number): CellSnapshot => {
      const cell = store.get(row, col)
      return { value: valueInputOf(cell), format: cell?.format ?? null }
    },
    [store],
  )

  /** Drops values typed into cells hidden by a merge and values a strict dropdown rejects. */
  const screenEdits = useCallback(
    (edits: PendingEdit[], record: boolean) => {
      const { merges: ms = NO_MERGES, validations: rs = NO_RULES } = sheetRef.current
      if (ms.length === 0 && rs.length === 0) return edits
      const out: PendingEdit[] = []
      let rejected = 0
      for (const e of edits) {
        if (!e.value) {
          out.push(e)
          continue
        }
        if (record && ms.length && isCovered(ms, e.row, e.col)) {
          if (e.format !== undefined) out.push({ row: e.row, col: e.col, format: e.format })
          continue
        }
        const rule = rs.length ? ruleAt(rs, e.row, e.col) : undefined
        const check = rule ? checkRuleValue(rule, e.value) : null
        if (!check) out.push(e)
        else if (check.ok) out.push(check.value === e.value ? e : { ...e, value: check.value })
        else {
          rejected++
          if (e.format !== undefined) out.push({ row: e.row, col: e.col, format: e.format })
        }
      }
      if (rejected > 0) {
        toast(
          rejected === 1
            ? 'A value was skipped because it is not in its dropdown list'
            : `${rejected} values were skipped because they are not in their dropdown lists`,
          'warning',
        )
      }
      return out
    },
    [toast],
  )

  const applyEdits = useCallback(
    (input: PendingEdit[], sel?: CellRange, record = true) => {
      if (readOnly || input.length === 0) return
      const edits = screenEdits(input, record)
      const changes: HistoryChange[] = []
      let maxRow = -1
      let maxCol = -1
      store.batch(() => {
        for (const e of edits) {
          const before = snapshot(e.row, e.col)
          const after: CellSnapshot = {
            value: e.value !== undefined ? e.value : before.value,
            format: e.format !== undefined ? cleanFormat(e.format) : before.format,
          }
          if (sameValue(before.value, after.value) && sameFormat(before.format, after.format)) continue
          store.setLocal(e.row, e.col, e)
          autosave.queue.enqueue(e)
          changes.push({ row: e.row, col: e.col, before, after })
          if (e.row > maxRow) maxRow = e.row
          if (e.col > maxCol) maxCol = e.col
        }
      })
      if (changes.length === 0) return
      if (record) undo.push({ changes, selection: sel ?? selRange })
      const s = sheetRef.current
      if (maxRow >= s.rowCount || maxCol >= s.columnCount) {
        onSheetChange({
          ...s,
          rowCount: Math.min(MAX_ROWS, Math.max(s.rowCount, maxRow + 1)),
          columnCount: Math.min(MAX_COLS, Math.max(s.columnCount, maxCol + 1)),
        })
      }
      autosave.schedule()
    },
    [autosave, onSheetChange, readOnly, screenEdits, selRange, snapshot, store, undo],
  )

  const replay = useCallback(
    (which: 'undo' | 'redo') => {
      if (readOnly) return
      const entry = which === 'undo' ? undo.undo() : undo.redo()
      if (!entry) return
      applyEdits(
        entry.changes.map((c) => {
          const snap = which === 'undo' ? c.before : c.after
          return { row: c.row, col: c.col, value: snap.value, format: snap.format }
        }),
        entry.selection,
        false,
      )
      const s = entry.selection
      setSelection({ anchor: { row: s.r1, col: s.c1 }, focus: { row: s.r2, col: s.c2 } })
    },
    [applyEdits, readOnly, undo],
  )

  const moveBy = useCallback(
    (row: number, col: number, move: 'down' | 'up' | 'right' | 'left' | 'none') => {
      const s = sheetRef.current
      const d = { down: [1, 0], up: [-1, 0], right: [0, 1], left: [0, -1], none: [0, 0] }[move]
      const t = stepOver(row, col, d[0], d[1], s.merges ?? NO_MERGES)
      const r = visibleRow(clamp(t.row, 0, s.rowCount - 1), d[0] < 0 ? -1 : 1, s.rowCount, hiddenRows)
      setSelection(single(r, clamp(t.col, 0, s.columnCount - 1)))
    },
    [hiddenRows, setSelection],
  )

  const commitEdit = useCallback(
    (move: 'down' | 'up' | 'right' | 'left' | 'none' = 'none') => {
      if (!editing) return
      const { row, col, text } = editing
      if (text.startsWith('=') && text.length > MAX_FORMULA_LENGTH) {
        toast(`Formulas can be at most ${MAX_FORMULA_LENGTH.toLocaleString()} characters`, 'error')
        return
      }
      if (text.length > MAX_TEXT_LENGTH) {
        toast(`A cell can hold at most ${MAX_TEXT_LENGTH.toLocaleString()} characters`, 'error')
        return
      }
      const cell = store.get(row, col)
      const parsed = cell?.format?.nf === 'text' && text !== '' && !text.startsWith('=')
        ? { value: { type: 'text' as const, v: text } }
        : parseInput(text)
      const rule = ruleAt(sheetRef.current.validations ?? NO_RULES, row, col)
      if (rule && !checkRuleValue(rule, parsed.value).ok) {
        toast(`"${text.trim()}" is not in this cell's dropdown list. Pick one of its options.`, 'error')
        return
      }
      setEditing(null)
      pickRef.current = null
      const edit: PendingEdit = { row, col }
      if (!sameValue(parsed.value, valueInputOf(cell))) edit.value = parsed.value
      if ('format' in parsed && parsed.format && !cell?.format?.nf) edit.format = patchFormat(cell?.format ?? null, parsed.format)
      if (edit.value !== undefined || edit.format !== undefined) {
        applyEdits([edit], { r1: row, c1: col, r2: row, c2: col })
      }
      moveBy(row, col, move)
      requestAnimationFrame(() => gridRef.current?.focus())
    },
    [applyEdits, editing, moveBy, store, toast],
  )

  const cancelEdit = useCallback(() => {
    setEditing(null)
    pickRef.current = null
    requestAnimationFrame(() => gridRef.current?.focus())
  }, [])

  const startEdit = useCallback(
    (initial?: string, at?: { row: number; col: number }) => {
      if (readOnly) return
      const target = at ?? selection.anchor
      const m = mergeAt(sheetRef.current.merges ?? NO_MERGES, target.row, target.col)
      const { row, col } = m ? { row: m.r1, col: m.c1 } : target
      pickRef.current = null
      setEditing({
        row,
        col,
        text: initial ?? editText(store.get(row, col)),
        mode: initial !== undefined ? 'enter' : 'edit',
        source: 'grid',
      })
    },
    [readOnly, selection.anchor, store],
  )

  const onEditText = useCallback((text: string) => {
    pickRef.current = null
    setEditing((e) => (e ? { ...e, text } : e))
  }, [])

  const onPickRef = useCallback(
    (range: CellRange, phase: 'start' | 'move') => {
      if (!editing || !editing.text.startsWith('=')) return false
      const text = editing.text
      let p = pickRef.current
      if (phase === 'start') {
        if (!(p && p.pos + p.len === text.length)) {
          if (!/[=(+\-*/,:^&<>]\s*$/.test(text)) return false
          p = { pos: text.length, len: 0 }
        }
      }
      if (!p) return false
      const refText = rangeToA1(range)
      const next = text.slice(0, p.pos) + refText + text.slice(p.pos + p.len)
      pickRef.current = { pos: p.pos, len: refText.length }
      setEditing({ ...editing, text: next })
      return true
    },
    [editing],
  )

  const onEditorKeyDown = useCallback(
    (e: KeyboardEvent<HTMLTextAreaElement | HTMLInputElement>) => {
      if (!editing) return
      if (e.key === 'Enter' && e.altKey && e.currentTarget instanceof HTMLTextAreaElement) {
        e.preventDefault()
        const el = e.currentTarget
        const { selectionStart: s, selectionEnd: en } = el
        const text = editing.text.slice(0, s) + '\n' + editing.text.slice(en)
        setEditing({ ...editing, text })
        requestAnimationFrame(() => el.setSelectionRange(s + 1, s + 1))
        return
      }
      if (e.key === 'Enter') {
        e.preventDefault()
        return commitEdit(e.shiftKey ? 'up' : 'down')
      }
      if (e.key === 'Tab') {
        e.preventDefault()
        return commitEdit(e.shiftKey ? 'left' : 'right')
      }
      if (e.key === 'Escape') {
        e.preventDefault()
        return cancelEdit()
      }
      if (e.key === 'F2') {
        e.preventDefault()
        return setEditing({ ...editing, mode: editing.mode === 'enter' ? 'edit' : 'enter' })
      }
      const arrows: Record<string, 'up' | 'down' | 'left' | 'right'> = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }
      if (arrows[e.key] && editing.mode === 'enter' && editing.source === 'grid' && !editing.text.startsWith('=')) {
        e.preventDefault()
        commitEdit(arrows[e.key])
      }
    },
    [cancelEdit, commitEdit, editing],
  )

  // ---- formatting ----------------------------------------------------------------

  const activeCell = store.get(selection.anchor.row, selection.anchor.col)
  const activeFormat = activeCell?.format ?? null

  const formatSelection = useCallback(
    (fn: (cur: CellFormat | null, row: number, col: number) => CellFormat | null) => {
      if (readOnly) return
      const range = selRange
      if (rangeCellCount(range) > MAX_FORMAT_CELLS) {
        toast(`Select at most ${MAX_FORMAT_CELLS.toLocaleString()} cells to format`, 'warning')
        return
      }
      const edits: PendingEdit[] = []
      for (let r = range.r1; r <= range.r2; r++) {
        if (hiddenRows.has(r)) continue
        for (let c = range.c1; c <= range.c2; c++) {
          const cur = store.get(r, c)?.format ?? null
          const next = fn(cur, r, c)
          if (!sameFormat(cur, next)) edits.push({ row: r, col: c, format: next })
        }
      }
      applyEdits(edits, range)
    },
    [applyEdits, hiddenRows, readOnly, selRange, store, toast],
  )

  const toggleFlag = useCallback(
    (flag: 'b' | 'i' | 'u' | 's' | 'wrap') => {
      const on = !activeFormat?.[flag]
      formatSelection((cur) => patchFormat(cur, { [flag]: on }))
    },
    [activeFormat, formatSelection],
  )

  const setFormat = useCallback((patch: Partial<CellFormat>) => formatSelection((cur) => patchFormat(cur, patch)), [formatSelection])

  const changeDecimals = useCallback(
    (delta: 1 | -1) => {
      const value = store.computed(selection.anchor.row, selection.anchor.col)
      let base = defaultDecimals(activeFormat)
      if (activeFormat?.dp === undefined && (!activeFormat?.nf || activeFormat.nf === 'general') && typeof value === 'number') {
        base = (String(Number(value.toPrecision(12))).split('.')[1] ?? '').length
      }
      const dp = clamp(base + delta, 0, 10)
      formatSelection((cur) => patchFormat(cur, { dp }))
    },
    [activeFormat, formatSelection, selection.anchor, store],
  )

  const applyBorders = useCallback(
    (mode: BorderMode) => {
      const range = selRange
      formatSelection((cur, r, c) => withBorders(cur, mode, range, r, c))
    },
    [formatSelection, selRange],
  )

  const clearFormat = useCallback(() => formatSelection(() => null), [formatSelection])

  // ---- sheet settings (sizes, freeze) ------------------------------------------

  const saveMeta = useCallback(
    (build: (s: SheetDto) => Omit<UpdateSheetBody, 'version'>) => {
      if (readOnly) return
      onSheetChange({ ...sheetRef.current, ...build(sheetRef.current) })
      metaChain.current = metaChain.current.then(async () => {
        const attempt = async (retry: boolean): Promise<void> => {
          const s = sheetRef.current
          try {
            const updated = await updateSheet(spreadsheetId, s.id, { version: s.version, ...build(s) })
            onSheetChange({ ...sheetRef.current, ...updated, rowCount: sheetRef.current.rowCount, columnCount: sheetRef.current.columnCount })
          } catch (e) {
            const c = spreadsheetConflictOf(e)
            if (retry && c?.reason === 'VERSION_CONFLICT' && c.sheet) {
              sheetRef.current = { ...sheetRef.current, ...c.sheet }
              return attempt(false)
            }
            toast(messageFromApi(e, 'Could not save sheet settings'), 'error')
            void onReloadSpreadsheet()
          }
        }
        await attempt(true)
      })
    },
    [onReloadSpreadsheet, onSheetChange, readOnly, spreadsheetId, toast],
  )

  const resizeColumn = useCallback(
    (col: number, width: number) => {
      const range = selRange
      const whole = range.r1 === 0 && range.r2 === sheetRef.current.rowCount - 1 && col >= range.c1 && col <= range.c2
      const cols = whole ? Array.from({ length: range.c2 - range.c1 + 1 }, (_, i) => range.c1 + i) : [col]
      saveMeta((s) => {
        const next = { ...s.columnWidths }
        for (const c of cols) next[String(c)] = width
        return { columnWidths: next }
      })
    },
    [saveMeta, selRange],
  )

  const resizeRow = useCallback(
    (row: number, height: number) => {
      const range = selRange
      const whole = range.c1 === 0 && range.c2 === sheetRef.current.columnCount - 1 && row >= range.r1 && row <= range.r2
      const rows = whole ? Array.from({ length: Math.min(1000, range.r2 - range.r1 + 1) }, (_, i) => range.r1 + i) : [row]
      saveMeta((s) => {
        const next = { ...s.rowHeights }
        for (const r of rows) next[String(r)] = height
        return { rowHeights: next }
      })
    },
    [saveMeta, selRange],
  )

  const freeze = useCallback(
    (axis: 'rows' | 'cols', count: number) => {
      const s = sheetRef.current
      const rows = axis === 'rows' ? count : s.frozenRows
      const cols = axis === 'cols' ? count : s.frozenCols
      if ((s.merges ?? NO_MERGES).some((m) => crossesFrozen(m, rows, cols))) {
        toast('Some merged cells cross that freeze line. Unmerge them first.', 'warning')
        return
      }
      saveMeta(() => (axis === 'rows' ? { frozenRows: count } : { frozenCols: count }))
    },
    [saveMeta, toast],
  )

  // ---- merged cells ------------------------------------------------------------------

  const commitMerge = useCallback(
    (range: CellRange, mode: MergeMode, clear: PendingEdit[]) => {
      if (clear.length) applyEdits(clear, range)
      saveMeta((s) => ({ merges: applyMerge(s.merges ?? NO_MERGES, range, mode) }))
    },
    [applyEdits, saveMeta],
  )

  const mergeCells = useCallback(
    (mode: MergeMode) => {
      if (readOnly) return
      const s = sheetRef.current
      const range = selRange
      const pieces = mergePieces(range, mode)
      if (pieces.length === 0) {
        toast(mode === 'all' ? 'Select at least two cells to merge' : `Select more than one ${mode === 'horizontal' ? 'column' : 'row'} to merge ${mode}ly`, 'warning')
        return
      }
      if (crossesFrozen(range, s.frozenRows, s.frozenCols)) {
        toast('Cells cannot be merged across frozen and unfrozen rows or columns', 'warning')
        return
      }
      if (rangeArea(pieces[0]) > SHEET_RULE_LIMITS.MAX_MERGE_CELLS) {
        toast(`A merged cell can cover at most ${SHEET_RULE_LIMITS.MAX_MERGE_CELLS.toLocaleString()} cells`, 'warning')
        return
      }
      if (applyMerge(s.merges ?? NO_MERGES, range, mode).length > SHEET_RULE_LIMITS.MAX_MERGES) {
        toast(`A sheet can have at most ${SHEET_RULE_LIMITS.MAX_MERGES.toLocaleString()} merged cells`, 'warning')
        return
      }
      const clear: PendingEdit[] = []
      for (const [k, cell] of store.entries()) {
        if (cell.type === null) continue
        const [r, c] = k.split(':').map(Number)
        if (inRange(range, r, c) && isCovered(pieces, r, c)) clear.push({ row: r, col: c, value: null })
      }
      if (clear.length) setMergeConfirm({ range, mode, clear })
      else commitMerge(range, mode, clear)
    },
    [commitMerge, readOnly, selRange, store, toast],
  )

  const unmerge = useCallback(() => {
    if (readOnly) return
    const range = selRange
    saveMeta((s) => ({ merges: removeMerges(s.merges ?? NO_MERGES, range) }))
  }, [readOnly, saveMeta, selRange])

  // ---- dropdowns ---------------------------------------------------------------------

  const openDropdownDialog = useCallback(() => {
    if (readOnly) return
    const rule = ruleAt(rules, selection.anchor.row, selection.anchor.col)
    if (rule) {
      setDdDialog({ rangeText: rangeToA1(rule.range), rule, seed: [] })
      return
    }
    const seen = new Map<string, string>()
    for (const [k, cell] of store.entries()) {
      const [r, c] = k.split(':').map(Number)
      if (!inRange(selRange, r, c)) continue
      const text = ruleText(valueInputOf(cell))?.trim()
      if (text && text.length <= SHEET_RULE_LIMITS.MAX_OPTION_LENGTH && !seen.has(text.toLowerCase())) seen.set(text.toLowerCase(), text)
      if (seen.size >= MAX_DROPDOWN_SEED) break
    }
    setDdDialog({ rangeText: rangeToA1(selRange), seed: [...seen.values()] })
  }, [readOnly, rules, selRange, selection.anchor, store])

  const saveDropdown = useCallback(
    (draft: DropdownDraft) => {
      const editingId = ddDialog?.rule?.id
      const rule: DropdownRule = { id: editingId ?? newRuleId(), range: draft.range, type: 'list', options: draft.options, strict: draft.strict }
      if (upsertRule(sheetRef.current.validations ?? NO_RULES, rule).length > SHEET_RULE_LIMITS.MAX_RULES) {
        toast(`A sheet can have at most ${SHEET_RULE_LIMITS.MAX_RULES} dropdown rules`, 'warning')
        return
      }
      setDdDialog(null)
      saveMeta((s) => ({ validations: upsertRule(s.validations ?? NO_RULES, rule) }))
    },
    [ddDialog, saveMeta, toast],
  )

  const removeDropdowns = useCallback(
    (range: CellRange, ruleId?: string) => {
      if (readOnly) return
      setDdDialog(null)
      saveMeta((s) => {
        const current = s.validations ?? NO_RULES
        return { validations: ruleId ? current.filter((r) => r.id !== ruleId) : clearRules(current, range) }
      })
    },
    [readOnly, saveMeta],
  )

  const openDropdown = useCallback(
    (row: number, col: number) => {
      if (readOnly) return false
      const rule = ruleAt(sheetRef.current.validations ?? NO_RULES, row, col)
      const rect = rule ? gridRef.current?.cellRect(row, col) : null
      if (!rect) return false
      setPicker({ row, col, rect })
      return true
    },
    [readOnly],
  )

  const closePicker = useCallback(() => {
    setPicker(null)
    requestAnimationFrame(() => gridRef.current?.focus())
  }, [])

  const pickOption = useCallback(
    (option: DropdownOption | null) => {
      if (!picker) return
      const { row, col } = picker
      closePicker()
      const value = option ? optionValue(option.value) : null
      if (!sameValue(value, valueInputOf(store.get(row, col)))) applyEdits([{ row, col, value }], { r1: row, c1: col, r2: row, c2: col })
    },
    [applyEdits, closePicker, picker, store],
  )

  // ---- filters -----------------------------------------------------------------------

  const { ensureRows } = data
  const filter = sheet.filter ?? null
  const filterSig = useMemo(() => JSON.stringify(filter), [filter])

  /** Recomputes which rows the filter hides (like Excel/Sheets, edits do not re-apply it by themselves). */
  const applyFilterView = useCallback(
    (f: SheetFilter | null) => {
      const hidden = f && hasActiveColumns(f) ? hiddenRowsFor(f, store) : NO_HIDDEN_ROWS
      setHiddenRows(hidden)
      if (f && hidden.size) {
        setSelection((s) => (hidden.has(s.anchor.row) ? single(f.range.r1, s.anchor.col) : s))
      }
    },
    [setSelection, store],
  )

  useEffect(() => {
    const f = sheetRef.current.filter ?? null
    if (!f || !hasActiveColumns(f)) {
      setHiddenRows(NO_HIDDEN_ROWS)
      return
    }
    let cancelled = false
    void ensureRows(f.range.r1, f.range.r2).then(() => {
      if (!cancelled) applyFilterView(sheetRef.current.filter ?? null)
    })
    return () => {
      cancelled = true
    }
  }, [applyFilterView, ensureRows, filterSig])

  /** Editors save the filter for everyone; viewers only filter their own view. */
  const saveFilter = useCallback(
    (next: SheetFilter | null) => {
      if (readOnly) onSheetChange({ ...sheetRef.current, filter: next })
      else saveMeta(() => ({ filter: next }))
    },
    [onSheetChange, readOnly, saveMeta],
  )

  const toggleFilter = useCallback(() => {
    const s = sheetRef.current
    setFilterMenu(null)
    if (s.filter) {
      saveFilter(null)
      return
    }
    let range = selRange
    if (rangeArea(range) === 1) {
      range = detectRegion(store, range.r1, range.c1, s.rowCount, s.columnCount)
    } else if (range.r1 === 0 && range.r2 === s.rowCount - 1) {
      range = { ...range, r2: clamp(store.extent().maxRow, Math.min(range.r1 + 1, range.r2), range.r2) }
    }
    if (range.r2 <= range.r1) {
      toast('Select a header row and the data below it to create a filter', 'warning')
      return
    }
    saveFilter({ range, columns: [] })
  }, [saveFilter, selRange, store, toast])

  const openFilter = useCallback(
    (col: number, rect: DOMRect) => {
      const f = sheetRef.current.filter
      if (!f) return
      void ensureRows(f.range.r1, f.range.r2).then(() => {
        const current = sheetRef.current.filter
        if (!current) return
        setFilterMenu({ col, rect, values: distinctValues(current, store, col, hiddenRowsFor(current, store, col)) })
      })
    },
    [ensureRows, store],
  )

  const closeFilterMenu = useCallback(() => {
    setFilterMenu(null)
    requestAnimationFrame(() => gridRef.current?.focus())
  }, [])

  const applyFilterChoice = useCallback(
    (choice: FilterChoice) => {
      const f = sheetRef.current.filter
      if (!f || !filterMenu) return
      const { col } = filterMenu
      const universe = distinctValues(f, store, col).map((v) => v.key)
      const values = chooseValues(f.columns.find((c) => c.col === col), universe, choice.listed, choice.unchecked)
      const next = values ? withColumn(f, { col, ...values, ...(choice.condition ? { condition: choice.condition } : {}) }) : null
      if (!next || listedValueCount(next) > FILTER_LIMITS.MAX_TOTAL_VALUES) {
        toast('Too many values are unchecked to save this filter. Use "Filter by condition" instead.', 'warning')
        return
      }
      closeFilterMenu()
      applyFilterView(next)
      saveFilter(next)
    },
    [applyFilterView, closeFilterMenu, filterMenu, saveFilter, store, toast],
  )

  // ---- clearing & structure ----------------------------------------------------

  const rangeLoaded = useCallback(
    (range: CellRange) => {
      const size = blockRowsFor(sheetRef.current.columnCount)
      for (let b = Math.floor(range.r1 / size); b <= Math.floor(range.r2 / size); b++) {
        if (!store.loadedBlocks.has(b)) return false
      }
      return true
    },
    [store],
  )

  const serverClear = useCallback(
    async (range: CellRange, clearFormat: boolean) => {
      if (!(await autosave.flush())) {
        toast('Save your pending changes first (check your connection), then try again.', 'warning')
        return
      }
      try {
        const res = await clearCells(spreadsheetId, sheetRef.current.id, {
          clientBatchId: uuid(),
          structureVersion: structureVersionRef.current,
          range,
          clearFormat,
        })
        if (res.revision === revisionRef.current + 1) revisionRef.current = res.revision
        undo.clear()
        await data.reloadLoaded()
      } catch (e) {
        if (spreadsheetConflictOf(e)?.reason === 'STRUCTURE_CHANGED') handlers.current.remoteStructure()
        else toast(messageFromApi(e, 'Could not clear the cells'), 'error')
      }
    },
    [autosave, data, revisionRef, spreadsheetId, structureVersionRef, toast, undo],
  )

  const clearContents = useCallback(
    (clearFmt = false) => {
      if (readOnly) return
      const range = selRange
      const skip = anyHiddenIn(range, hiddenRows) ? hiddenRows : NO_HIDDEN_ROWS
      const clearLoaded = () => {
        const edits: PendingEdit[] = []
        for (const [k, cell] of store.entries()) {
          const [r, c] = k.split(':').map(Number)
          if (r < range.r1 || r > range.r2 || c < range.c1 || c > range.c2 || skip.has(r)) continue
          if (cell.type !== null || (clearFmt && cell.format)) {
            edits.push(clearFmt ? { row: r, col: c, value: null, format: null } : { row: r, col: c, value: null })
          }
        }
        applyEdits(edits, range)
      }
      // Rows hidden by a filter must survive, so their range is always cleared cell by cell.
      if (skip.size > 0) {
        if (rangeLoaded(range)) clearLoaded()
        else void ensureRows(range.r1, range.r2).then(clearLoaded)
        return
      }
      if (!rangeLoaded(range) || rangeCellCount(range) > MAX_FORMAT_CELLS * 5) {
        void serverClear(range, clearFmt)
        return
      }
      clearLoaded()
    },
    [applyEdits, ensureRows, hiddenRows, rangeLoaded, readOnly, selRange, serverClear, store],
  )

  const structure = useCallback(
    async (axis: 'rows' | 'columns', op: 'insert' | 'delete', index: number, count: number) => {
      if (readOnly) return
      setEditing(null)
      if (!(await autosave.flush())) {
        toast('Save your pending changes first (check your connection), then try again.', 'warning')
        return
      }
      try {
        const res = await changeStructure(spreadsheetId, sheetRef.current.id, axis, {
          clientBatchId: uuid(),
          structureVersion: structureVersionRef.current,
          op,
          index,
          count,
        })
        onSheetChange(res.sheet)
        undo.clear()
        setSelection((s) =>
          single(clamp(s.anchor.row, 0, res.sheet.rowCount - 1), clamp(s.anchor.col, 0, res.sheet.columnCount - 1)),
        )
        await data.resetAndLoad(viewportRows.current.r1, viewportRows.current.r2, res.sheet)
      } catch (e) {
        if (spreadsheetConflictOf(e)?.reason === 'STRUCTURE_CHANGED') handlers.current.remoteStructure()
        else toast(messageFromApi(e, 'Could not change rows or columns'), 'error')
      }
    },
    [autosave, data, onSheetChange, readOnly, spreadsheetId, structureVersionRef, toast, undo],
  )

  // ---- conflicts -------------------------------------------------------------------

  const resolveConflict = useCallback(
    (keepMine: boolean) => {
      if (!conflict) return
      if (keepMine) {
        store.applyVersions(conflict.theirs.map((t) => ({ row: t.row, col: t.col, version: t.version })))
        for (const m of conflict.mine) autosave.queue.enqueue(m)
        autosave.schedule()
      } else {
        store.applyServerCells(conflict.theirs, undefined, true)
      }
      conflictKeys.current.clear()
      setConflict(null)
    },
    [autosave, conflict, store],
  )

  // ---- clipboard & keyboard -----------------------------------------------------------

  const selectRange = useCallback(
    (r: CellRange) => setSelection({ anchor: { row: r.r1, col: r.c1 }, focus: { row: r.r2, col: r.c2 } }),
    [],
  )
  const clipboard = useClipboard({
    sheetId: sheet.id,
    store,
    selection: selRange,
    readOnly,
    applyEdits: (edits, sel) => applyEdits(edits, sel),
    onSelect: selectRange,
    notify: toast,
    hiddenRows,
  })

  const onGridKeyDown = useGridKeyboard({
    store,
    rowCount: sheet.rowCount,
    colCount: sheet.columnCount,
    selection,
    merges,
    hiddenRows,
    readOnly,
    setSelection,
    startEdit: (initial) => startEdit(initial),
    openDropdown: () => openDropdown(selection.anchor.row, selection.anchor.col),
    clearContents: () => clearContents(false),
    undo: () => replay('undo'),
    redo: () => replay('redo'),
    toggle: toggleFlag,
    clearFormat,
    escape: clipboard.clearCopy,
    pageRows: () => gridRef.current?.pageRows() ?? 20,
  })

  const onViewportRows = useCallback(
    (r1: number, r2: number) => {
      viewportRows.current = { r1, r2 }
      void data.ensureRows(Math.max(0, r1 - 50), r2 + 50)
    },
    [data],
  )

  // ---- context menu ------------------------------------------------------------------

  const menuItems = useMemo((): MenuEntry[] => {
    if (!menu) return []
    const r = selRange
    const nRows = r.r2 - r.r1 + 1
    const nCols = r.c2 - r.c1 + 1
    const rowsLabel = nRows === 1 ? '1 row' : `${nRows} rows`
    const colsLabel = nCols === 1 ? '1 column' : `${nCols} columns`
    const clip: MenuEntry[] = [
      { label: 'Cut', shortcut: 'Ctrl+X', disabled: readOnly, onSelect: () => void clipboard.copyToSystem(true) },
      { label: 'Copy', shortcut: 'Ctrl+C', onSelect: () => void clipboard.copyToSystem(false) },
      { label: 'Paste', shortcut: 'Ctrl+V', disabled: readOnly, onSelect: () => void clipboard.pasteFromSystem(false) },
      { label: 'Paste values only', disabled: readOnly, onSelect: () => void clipboard.pasteFromSystem(true) },
      'sep',
    ]
    const rowOps: MenuEntry[] = [
      { label: `Insert ${rowsLabel} above`, disabled: readOnly, onSelect: () => void structure('rows', 'insert', r.r1, nRows) },
      { label: `Insert ${rowsLabel} below`, disabled: readOnly, onSelect: () => void structure('rows', 'insert', r.r2 + 1, nRows) },
      { label: nRows === 1 ? `Delete row ${r.r1 + 1}` : `Delete rows ${r.r1 + 1}–${r.r2 + 1}`, danger: true, disabled: readOnly, onSelect: () => void structure('rows', 'delete', r.r1, nRows) },
    ]
    const colOps: MenuEntry[] = [
      { label: `Insert ${colsLabel} left`, disabled: readOnly, onSelect: () => void structure('columns', 'insert', r.c1, nCols) },
      { label: `Insert ${colsLabel} right`, disabled: readOnly, onSelect: () => void structure('columns', 'insert', r.c2 + 1, nCols) },
      { label: nCols === 1 ? 'Delete column' : `Delete ${colsLabel}`, danger: true, disabled: readOnly, onSelect: () => void structure('columns', 'delete', r.c1, nCols) },
    ]
    const clear: MenuEntry[] = [
      'sep',
      { label: 'Clear contents', shortcut: 'Delete', disabled: readOnly, onSelect: () => clearContents(false) },
      { label: 'Clear formatting', shortcut: 'Ctrl+\\', disabled: readOnly, onSelect: clearFormat },
    ]
    if (menu.target.kind === 'row') return [...clip, ...rowOps, ...clear]
    if (menu.target.kind === 'col') return [...clip, ...colOps, ...clear]
    const activeMerge = mergeAt(merges, selection.anchor.row, selection.anchor.col)
    const cellOps: MenuEntry[] = ['sep']
    if (merges.some((m) => rangesOverlap(m, r))) cellOps.push({ label: 'Unmerge cells', disabled: readOnly, onSelect: unmerge })
    if (!activeMerge || !sameRange(activeMerge, r)) {
      cellOps.push({ label: 'Merge cells', disabled: readOnly || rangeArea(r) < 2, onSelect: () => mergeCells('all') })
    }
    const hasRule = !!ruleAt(rules, selection.anchor.row, selection.anchor.col)
    cellOps.push({ label: hasRule ? 'Edit dropdown…' : 'Dropdown…', disabled: readOnly, onSelect: openDropdownDialog })
    if (rules.some((v) => rangesOverlap(v.range, r))) {
      cellOps.push({ label: 'Remove dropdown', disabled: readOnly, onSelect: () => removeDropdowns(r) })
    }
    cellOps.push({ label: filter ? 'Remove filter' : 'Create a filter', onSelect: toggleFilter })
    return [...clip, ...rowOps, 'sep', ...colOps, ...cellOps, ...clear]
  }, [
    clearContents, clearFormat, clipboard, filter, menu, merges, mergeCells, openDropdownDialog, readOnly, removeDropdowns,
    rules, selRange, selection.anchor, structure, toggleFilter, unmerge,
  ])

  // ---- formula bar & status -------------------------------------------------------------

  const { row: ar, col: ac } = selection.anchor
  const barText = editing ? editing.text : editText(activeCell)
  const activeMerge = mergeAt(merges, ar, ac)
  const activeRule = ruleAt(rules, ar, ac)
  const singleCell = (selRange.r1 === selRange.r2 && selRange.c1 === selRange.c2) || (!!activeMerge && sameRange(activeMerge, selRange))
  const address = singleCell ? toA1(ar, ac) : rangeToA1(selRange)
  const pickerRule = picker ? ruleAt(rules, picker.row, picker.col) : undefined
  const pickerText = picker ? ruleText(valueInputOf(store.get(picker.row, picker.col))) : null
  const pickerCurrent = pickerRule && pickerText ? (optionFor(pickerRule, pickerText)?.value ?? pickerText) : null

  const stats = useMemo(() => {
    void tick
    if (rangeCellCount(selRange) < 2 || rangeCellCount(selRange) > MAX_STATS_CELLS) return null
    let sum = 0
    let nums = 0
    let count = 0
    for (let r = selRange.r1; r <= selRange.r2; r++) {
      if (hiddenRows.has(r)) continue
      for (let c = selRange.c1; c <= selRange.c2; c++) {
        const v = store.computed(r, c)
        if (v === null || v === '') continue
        count++
        if (typeof v === 'number') {
          sum += v
          nums++
        }
      }
    }
    if (count === 0) return null
    return { sum, avg: nums ? sum / nums : null, count, nums }
  }, [hiddenRows, selRange, store, tick])
  const filterRows = filter && hiddenRows.size ? filter.range.r2 - filter.range.r1 : 0
  const filterTitle = filterMenu
    ? `Column ${columnToLetters(filterMenu.col)}${filter ? ` · ${displayText(store.computed(filter.range.r1, filterMenu.col), store.get(filter.range.r1, filterMenu.col)).slice(0, 40)}` : ''}`
    : ''

  const onNameBox = useCallback(
    (input: string) => {
      const r = parseRange(input)
      const s = sheetRef.current
      if (!r || r.r2 >= s.rowCount || r.c2 >= s.columnCount) {
        toast(`"${input}" is not a valid cell reference in this sheet`, 'warning')
        return false
      }
      selectRange(r)
      requestAnimationFrame(() => gridRef.current?.focus())
      return true
    },
    [selectRange, toast],
  )

  return (
    <div className="xs-workspace">
      <SheetToolbar
        format={activeFormat}
        readOnly={readOnly}
        canUndo={undo.canUndo}
        canRedo={undo.canRedo}
        frozenRows={sheet.frozenRows}
        frozenCols={sheet.frozenCols}
        activeRow={ar}
        activeCol={ac}
        onUndo={() => replay('undo')}
        onRedo={() => replay('redo')}
        onToggle={toggleFlag}
        onSet={setFormat}
        onDecimals={changeDecimals}
        onBorders={applyBorders}
        onClearFormat={clearFormat}
        onFreeze={freeze}
        canMerge={!singleCell}
        canUnmerge={merges.some((m) => rangesOverlap(m, selRange))}
        onMerge={mergeCells}
        onUnmerge={unmerge}
        hasDropdown={!!activeRule}
        onDropdown={openDropdownDialog}
        hasFilter={!!filter}
        onToggleFilter={toggleFilter}
      />
      <FormulaBar
        address={address}
        text={barText}
        editing={!!editing}
        readOnly={readOnly}
        onFocusEdit={() => {
          if (editing) setEditing({ ...editing, source: 'bar' })
          else setEditing({ row: ar, col: ac, text: editText(activeCell), mode: 'edit', source: 'bar' })
        }}
        onChange={(text) => {
          pickRef.current = null
          setEditing((e) => (e ? { ...e, text } : { row: ar, col: ac, text, mode: 'edit', source: 'bar' }))
        }}
        onKeyDown={onEditorKeyDown}
        onNavigate={onNameBox}
      />
      {conflict && <ConflictBanner conflict={conflict} onKeepMine={() => resolveConflict(true)} onUseTheirs={() => resolveConflict(false)} />}
      {data.loadError && (
        <div className="xs-banner xs-banner--error" role="alert">
          {data.loadError}
          <button type="button" className="btn btn--sm" onClick={() => void data.reloadLoaded()}>Retry</button>
        </div>
      )}
      <div className="xs-grid-host">
        {data.initialLoading && <div className="xs-grid-loading" role="status">Loading cells…</div>}
        <SheetGrid
          ref={gridRef}
          sheet={sheet}
          store={store}
          tick={tick}
          selection={selection}
          onSelectionChange={setSelection}
          editing={editing}
          onEditText={onEditText}
          onStartEdit={(row, col) => startEdit(undefined, { row, col })}
          onEditorKeyDown={onEditorKeyDown}
          onPickRef={onPickRef}
          onBeforeSelect={() => {
            if (editing) commitEdit('none')
          }}
          copyRange={clipboard.copyRange}
          readOnly={readOnly}
          onKeyDown={onGridKeyDown}
          onCopy={clipboard.onCopy}
          onCut={clipboard.onCut}
          onPaste={clipboard.onPaste}
          onContextMenu={(x, y, target) => setMenu({ x, y, target })}
          onResizeColumn={resizeColumn}
          onResizeRow={resizeRow}
          onViewportRows={onViewportRows}
          onOpenDropdown={openDropdown}
          hiddenRows={hiddenRows}
          onOpenFilter={openFilter}
        />
      </div>
      <div className="xs-statusbar" aria-live="polite">
        {filterRows > 0 && (
          <span className="xs-statusbar__filter">
            Showing {(filterRows - hiddenRows.size).toLocaleString()} of {filterRows.toLocaleString()} rows
          </span>
        )}
        {stats && (
          <>
            {stats.nums > 0 && <span>Sum: <strong>{displayText(stats.sum, undefined)}</strong></span>}
            {stats.avg !== null && <span>Average: <strong>{displayText(stats.avg, undefined)}</strong></span>}
            <span>Count: <strong>{stats.count}</strong></span>
          </>
        )}
      </div>
      {menu && <GridContextMenu x={menu.x} y={menu.y} items={menuItems} onClose={() => setMenu(null)} />}
      {picker && pickerRule && (
        <DropdownPicker rect={picker.rect} rule={pickerRule} current={pickerCurrent} onPick={pickOption} onClose={closePicker} />
      )}
      {filterMenu && filter && (
        <FilterMenu
          key={`${filterMenu.col}:${filterSig}`}
          rect={filterMenu.rect}
          title={filterTitle}
          column={filter.columns.find((c) => c.col === filterMenu.col)}
          values={filterMenu.values}
          onApply={applyFilterChoice}
          onClose={closeFilterMenu}
        />
      )}
      <DropdownDialog
        open={!!ddDialog}
        rangeText={ddDialog?.rangeText ?? ''}
        rule={ddDialog?.rule}
        seed={ddDialog?.seed ?? []}
        rowCount={sheet.rowCount}
        columnCount={sheet.columnCount}
        onSave={saveDropdown}
        onRemove={() => ddDialog?.rule && removeDropdowns(ddDialog.rule.range, ddDialog.rule.id)}
        onClose={() => setDdDialog(null)}
      />
      <ConfirmDialog
        open={!!mergeConfirm}
        title="Merge cells?"
        message="Merging keeps only the upper-left value of each merged cell. The other values will be cleared."
        confirmLabel="Merge"
        onConfirm={() => {
          if (mergeConfirm) commitMerge(mergeConfirm.range, mergeConfirm.mode, mergeConfirm.clear)
          setMergeConfirm(null)
        }}
        onCancel={() => setMergeConfirm(null)}
      />
    </div>
  )
})

export default SheetWorkspace

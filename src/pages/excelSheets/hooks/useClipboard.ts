import { useCallback, useState, type ClipboardEvent } from 'react'
import type { CellValueInput } from '../../../api/excelSheetTypes'
import { rangeCellCount, type CellRange } from '../../../lib/spreadsheet/address'
import type { PendingEdit } from '../../../lib/spreadsheet/changeQueue'
import { parseTSV, pasteOrigins, shiftedValue, toTSV, type InternalClipboard } from '../../../lib/spreadsheet/clipboard'
import { anyHiddenIn } from '../../../lib/spreadsheet/filterOps'
import { copyText, parseInput } from '../../../lib/spreadsheet/formatValue'
import { isError, type Value } from '../../../lib/spreadsheet/formula'
import type { SheetStore } from '../../../lib/spreadsheet/sheetStore'
import { valueInputOf, type ClientCell } from '../../../lib/spreadsheet/types'

export const MAX_COPY_CELLS = 100_000
export const MAX_PASTE_CELLS = 50_000
const MAX_ROWS = 50_000
const MAX_COLS = 500

/** Survives sheet switches so users can copy between sheets of the same spreadsheet. */
let internalClipboard: InternalClipboard | null = null

function literalOf(value: Value): CellValueInput | null {
  if (value === null) return null
  if (isError(value)) return { type: 'text', v: value.code }
  if (typeof value === 'number') return { type: 'number', v: value }
  if (typeof value === 'boolean') return { type: 'boolean', v: value }
  return value === '' ? null : { type: 'text', v: value }
}

interface Args {
  sheetId: string
  store: SheetStore
  selection: CellRange
  readOnly: boolean
  applyEdits: (edits: PendingEdit[], selection?: CellRange) => void
  onSelect: (range: CellRange) => void
  notify: (msg: string, kind?: 'success' | 'error' | 'info' | 'warning') => void
  /** Rows hidden by a filter; they are left out of copies. */
  hiddenRows: ReadonlySet<number>
}

export function useClipboard({ sheetId, store, selection, readOnly, applyEdits, onSelect, notify, hiddenRows }: Args) {
  const [copyRange, setCopyRange] = useState<CellRange | null>(
    internalClipboard?.sheetId === sheetId ? internalClipboard.source : null,
  )

  const capture = useCallback(
    (cut: boolean): InternalClipboard | null => {
      const r = selection
      if (rangeCellCount(r) > MAX_COPY_CELLS) {
        notify(`Select at most ${MAX_COPY_CELLS.toLocaleString()} cells to copy`, 'warning')
        return null
      }
      const skipRows = anyHiddenIn(r, hiddenRows)
      if (skipRows && cut) {
        notify('Rows hidden by the filter are selected. Copy the cells instead of cutting them.', 'warning')
        return null
      }
      const cells: (ClientCell | null)[][] = []
      const text: string[][] = []
      for (let row = r.r1; row <= r.r2; row++) {
        if (skipRows && hiddenRows.has(row)) continue
        const rowCells: (ClientCell | null)[] = []
        const rowText: string[] = []
        for (let col = r.c1; col <= r.c2; col++) {
          const cell = store.get(row, col)
          rowCells.push(cell ? { ...cell } : null)
          rowText.push(copyText(store.computed(row, col), cell))
        }
        cells.push(rowCells)
        text.push(rowText)
      }
      const clip: InternalClipboard = { source: r, cells, text: toTSV(text), cut, sheetId }
      // Pasting relies on cells lining up with the source range, so a copy that skipped rows is pasted as text.
      internalClipboard = skipRows ? null : clip
      setCopyRange(skipRows ? null : r)
      return clip
    },
    [hiddenRows, notify, selection, sheetId, store],
  )

  const paste = useCallback(
    (text: string, valuesOnly = false) => {
      if (readOnly) return
      const internal = internalClipboard && internalClipboard.text === text ? internalClipboard : null
      const rows = internal ? null : parseTSV(text)
      const srcRows = internal ? internal.cells.length : rows!.length
      const srcCols = internal ? internal.cells[0]?.length ?? 0 : Math.max(0, ...rows!.map((r) => r.length))
      if (srcRows === 0 || srcCols === 0) return
      const origins = pasteOrigins(srcRows, srcCols, selection)
      if (origins.length * srcRows * srcCols > MAX_PASTE_CELLS) {
        notify(`Paste is limited to ${MAX_PASTE_CELLS.toLocaleString()} cells`, 'warning')
        return
      }
      const edits: PendingEdit[] = []
      const written = new Set<string>()
      for (const o of origins) {
        for (let i = 0; i < srcRows; i++) {
          for (let j = 0; j < srcCols; j++) {
            const row = o.row + i
            const col = o.col + j
            if (row >= MAX_ROWS || col >= MAX_COLS) continue
            written.add(`${row}:${col}`)
            if (internal) {
              const cell = internal.cells[i][j]
              const src = { row: internal.source.r1 + i, col: internal.source.c1 + j }
              const value = valuesOnly
                ? internal.sheetId === sheetId
                  ? literalOf(store.computed(src.row, src.col))
                  : valueInputOf(cell ?? undefined)?.type === 'formula'
                    ? null
                    : valueInputOf(cell ?? undefined)
                : internal.cut
                  ? valueInputOf(cell ?? undefined)
                  : shiftedValue(cell, row - src.row, col - src.col)
              edits.push(valuesOnly ? { row, col, value } : { row, col, value, format: cell?.format ?? null })
            } else {
              const parsed = parseInput(rows![i]?.[j] ?? '')
              const current = store.get(row, col)?.format ?? null
              const edit: PendingEdit = { row, col, value: parsed.value }
              if (parsed.format && !current?.nf) edit.format = { ...(current ?? {}), ...parsed.format }
              edits.push(edit)
            }
          }
        }
      }
      if (internal?.cut && !valuesOnly && internal.sheetId === sheetId) {
        const s = internal.source
        for (let row = s.r1; row <= s.r2; row++) {
          for (let col = s.c1; col <= s.c2; col++) {
            if (!written.has(`${row}:${col}`)) edits.push({ row, col, value: null, format: null })
          }
        }
        internalClipboard = null
        setCopyRange(null)
      }
      const last = origins[origins.length - 1]
      const target = {
        r1: origins[0].row,
        c1: origins[0].col,
        r2: Math.min(MAX_ROWS - 1, last.row + srcRows - 1),
        c2: Math.min(MAX_COLS - 1, last.col + srcCols - 1),
      }
      applyEdits(edits, target)
      onSelect(target)
    },
    [applyEdits, notify, onSelect, readOnly, selection, sheetId, store],
  )

  const onCopy = useCallback(
    (e: ClipboardEvent<HTMLDivElement>) => {
      const clip = capture(false)
      if (!clip) return
      e.preventDefault()
      e.clipboardData.setData('text/plain', clip.text)
    },
    [capture],
  )

  const onCut = useCallback(
    (e: ClipboardEvent<HTMLDivElement>) => {
      if (readOnly) return
      const clip = capture(true)
      if (!clip) return
      e.preventDefault()
      e.clipboardData.setData('text/plain', clip.text)
    },
    [capture, readOnly],
  )

  const onPaste = useCallback(
    (e: ClipboardEvent<HTMLDivElement>) => {
      e.preventDefault()
      paste(e.clipboardData.getData('text/plain'))
    },
    [paste],
  )

  const copyToSystem = useCallback(
    async (cut: boolean) => {
      const clip = capture(cut)
      if (!clip) return
      try {
        await navigator.clipboard.writeText(clip.text)
      } catch {
        // In-app paste still works through the internal clipboard.
      }
    },
    [capture],
  )

  const pasteFromSystem = useCallback(
    async (valuesOnly = false) => {
      try {
        const text = await navigator.clipboard.readText()
        paste(text, valuesOnly)
      } catch {
        if (internalClipboard) paste(internalClipboard.text, valuesOnly)
        else notify('Your browser blocked clipboard access. Use Ctrl+V to paste.', 'info')
      }
    },
    [notify, paste],
  )

  const clearCopy = useCallback(() => {
    setCopyRange(null)
    if (internalClipboard?.sheetId === sheetId) internalClipboard = null
  }, [sheetId])

  return { copyRange, onCopy, onCut, onPaste, copyToSystem, pasteFromSystem, clearCopy }
}

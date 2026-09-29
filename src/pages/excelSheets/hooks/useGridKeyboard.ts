import { useCallback, type KeyboardEvent } from 'react'
import type { CellRange } from '../../../lib/spreadsheet/address'
import { visibleRow } from '../../../lib/spreadsheet/filterOps'
import { stepOver } from '../../../lib/spreadsheet/mergeOps'
import { jumpTarget } from '../../../lib/spreadsheet/navigation'
import type { SheetStore } from '../../../lib/spreadsheet/sheetStore'
import { clamp } from '../../../lib/spreadsheet/gridMetrics'
import type { Selection } from '../../../lib/spreadsheet/types'

type Flag = 'b' | 'i' | 'u' | 's'

interface Actions {
  store: SheetStore
  rowCount: number
  colCount: number
  selection: Selection
  merges: CellRange[]
  hiddenRows: ReadonlySet<number>
  readOnly: boolean
  setSelection: (sel: Selection) => void
  startEdit: (initial?: string) => void
  /** Opens the dropdown list of the active cell; false when it has none. */
  openDropdown: () => boolean
  clearContents: () => void
  undo: () => void
  redo: () => void
  toggle: (flag: Flag) => void
  clearFormat: () => void
  escape: () => void
  pageRows: () => number
}

const filledIn = (store: SheetStore) => (r: number, c: number) => {
  const cell = store.get(r, c)
  return !!cell && cell.type !== null && cell.v !== null && cell.v !== ''
}

/** Keyboard handling for the grid when no cell is being edited (Google Sheets / Excel conventions). */
export function useGridKeyboard(a: Actions) {
  return useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      const ctrl = e.ctrlKey || e.metaKey
      const { anchor, focus } = a.selection
      const maxRow = a.rowCount - 1
      const maxCol = a.colCount - 1

      const moveTo = (row: number, col: number, extend: boolean) => {
        const from = extend ? focus.row : anchor.row
        const r = clamp(row, 0, maxRow)
        const target = { row: visibleRow(r, r < from ? -1 : 1, a.rowCount, a.hiddenRows), col: clamp(col, 0, maxCol) }
        a.setSelection(extend ? { anchor, focus: target } : { anchor: target, focus: target })
      }
      const arrow = (dRow: number, dCol: number) => {
        e.preventDefault()
        const from = e.shiftKey ? focus : anchor
        if (ctrl) {
          const t = jumpTarget(filledIn(a.store), from.row, from.col, dRow, dCol, maxRow, maxCol)
          moveTo(t.row, t.col, e.shiftKey)
        } else {
          const t = stepOver(from.row, from.col, dRow, dCol, a.merges)
          moveTo(t.row, t.col, e.shiftKey)
        }
      }
      const step = (dRow: number, dCol: number) => {
        e.preventDefault()
        const t = stepOver(anchor.row, anchor.col, dRow, dCol, a.merges)
        moveTo(t.row, t.col, false)
      }

      if (e.altKey && !ctrl && e.key === 'ArrowDown' && !a.readOnly) {
        e.preventDefault()
        a.openDropdown()
        return
      }

      if (ctrl && !e.altKey) {
        const k = e.key.toLowerCase()
        if (k === 'z' && !e.shiftKey) return e.preventDefault(), a.undo()
        if (k === 'y' || (k === 'z' && e.shiftKey)) return e.preventDefault(), a.redo()
        if (k === 'a') return e.preventDefault(), a.setSelection({ anchor: { row: 0, col: 0 }, focus: { row: maxRow, col: maxCol } })
        if (!a.readOnly && (k === 'b' || k === 'i' || k === 'u')) return e.preventDefault(), a.toggle(k)
        if (!a.readOnly && k === '\\') return e.preventDefault(), a.clearFormat()
        if (e.key === 'Home') return e.preventDefault(), moveTo(0, 0, e.shiftKey)
        if (e.key === 'End') {
          e.preventDefault()
          const { maxRow: r, maxCol: c } = a.store.extent()
          return moveTo(Math.max(0, r), Math.max(0, c), e.shiftKey)
        }
      }
      if (e.altKey && e.shiftKey && e.key === '%' && !a.readOnly) return e.preventDefault(), a.toggle('s')

      switch (e.key) {
        case 'ArrowUp':
          return arrow(-1, 0)
        case 'ArrowDown':
          return arrow(1, 0)
        case 'ArrowLeft':
          return arrow(0, -1)
        case 'ArrowRight':
          return arrow(0, 1)
        case 'Tab':
          return step(0, e.shiftKey ? -1 : 1)
        case 'Enter':
          e.preventDefault()
          if (e.shiftKey) return step(-1, 0)
          if (!a.readOnly && !a.openDropdown()) a.startEdit()
          return
        case 'F2':
          e.preventDefault()
          if (!a.readOnly) a.startEdit()
          return
        case 'Delete':
        case 'Backspace':
          e.preventDefault()
          if (!a.readOnly) a.clearContents()
          return
        case 'Escape':
          return a.escape()
        case 'Home':
          e.preventDefault()
          return moveTo(focus.row, 0, e.shiftKey)
        case 'End': {
          e.preventDefault()
          let last = 0
          for (let c = maxCol; c >= 0; c--) {
            if (filledIn(a.store)(focus.row, c)) {
              last = c
              break
            }
          }
          return moveTo(focus.row, last, e.shiftKey)
        }
        case 'PageDown':
          e.preventDefault()
          return moveTo((e.shiftKey ? focus : anchor).row + a.pageRows(), (e.shiftKey ? focus : anchor).col, e.shiftKey)
        case 'PageUp':
          e.preventDefault()
          return moveTo((e.shiftKey ? focus : anchor).row - a.pageRows(), (e.shiftKey ? focus : anchor).col, e.shiftKey)
      }

      if (!ctrl && !e.altKey && e.key.length === 1 && !a.readOnly && !e.nativeEvent.isComposing) {
        e.preventDefault()
        a.startEdit(e.key)
      }
    },
    [a],
  )
}

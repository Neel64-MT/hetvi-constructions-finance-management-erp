import type { CellFormat, CellValueInput } from '../../api/excelSheetTypes'
import type { CellRange } from './address'

export interface CellSnapshot {
  value: CellValueInput | null
  format: CellFormat | null
}

export interface HistoryChange {
  row: number
  col: number
  before: CellSnapshot
  after: CellSnapshot
}

export interface HistoryEntry {
  changes: HistoryChange[]
  selection: CellRange
}

/** Bounded undo/redo stack of cell edits. Undo replays `before` snapshots as a normal save. */
export class UndoStack {
  private undoList: HistoryEntry[] = []
  private redoList: HistoryEntry[] = []

  constructor(private readonly limit = 100) {}

  push(entry: HistoryEntry): void {
    if (entry.changes.length === 0) return
    this.undoList.push(entry)
    if (this.undoList.length > this.limit) this.undoList.shift()
    this.redoList = []
  }

  undo(): HistoryEntry | null {
    const e = this.undoList.pop()
    if (!e) return null
    this.redoList.push(e)
    return e
  }

  redo(): HistoryEntry | null {
    const e = this.redoList.pop()
    if (!e) return null
    this.undoList.push(e)
    return e
  }

  get canUndo(): boolean {
    return this.undoList.length > 0
  }

  get canRedo(): boolean {
    return this.redoList.length > 0
  }

  clear(): void {
    this.undoList = []
    this.redoList = []
  }
}

import type { CellDto, CellFormat, CellValueInput } from '../../api/excelSheetTypes'
import type { CellRange } from './address'
import { dateToSerial, FormulaEvaluator, type RawCellInput, type Value } from './formula'
import { cellKey, cleanFormat, fromDto, inRange, isBlankCell, type ClientCell } from './types'

export interface LocalEdit {
  value?: CellValueInput | null
  format?: CellFormat | null
}

type Listener = () => void

/**
 * Sparse in-memory copy of one sheet's cells plus a formula evaluator over it.
 * Emits a change tick so React can re-render via useSyncExternalStore.
 */
export class SheetStore {
  private readonly cells = new Map<string, ClientCell>()
  private readonly listeners = new Set<Listener>()
  private tick = 0
  private batching = 0
  private dirty = false
  readonly evaluator: FormulaEvaluator
  /** Row blocks already fetched from the server. */
  readonly loadedBlocks = new Set<number>()

  constructor() {
    this.evaluator = new FormulaEvaluator((r, c) => this.rawInput(r, c))
  }

  get(row: number, col: number): ClientCell | undefined {
    return this.cells.get(cellKey(row, col))
  }

  version(row: number, col: number): number {
    return this.cells.get(cellKey(row, col))?.version ?? 0
  }

  get size(): number {
    return this.cells.size
  }

  entries(): IterableIterator<[string, ClientCell]> {
    return this.cells.entries()
  }

  rawInput(row: number, col: number): RawCellInput | undefined {
    const c = this.cells.get(cellKey(row, col))
    if (!c || c.type === null || c.v === null) return undefined
    switch (c.type) {
      case 'formula':
        return { value: null, formula: String(c.v) }
      case 'date': {
        const d = new Date(String(c.v))
        return { value: Number.isNaN(d.getTime()) ? String(c.v) : dateToSerial(d) }
      }
      case 'number':
        return { value: Number(c.v) }
      case 'boolean':
        return { value: Boolean(c.v) }
      default:
        return { value: String(c.v) }
    }
  }

  computed(row: number, col: number): Value {
    return this.evaluator.getValue(row, col)
  }

  /** Applies a local edit; the server version is kept so it can be sent as `baseVersion`. */
  setLocal(row: number, col: number, edit: LocalEdit): void {
    const k = cellKey(row, col)
    const prev = this.cells.get(k)
    const next: ClientCell = {
      type: prev?.type ?? null,
      v: prev?.v ?? null,
      format: prev?.format ?? null,
      version: prev?.version ?? 0,
    }
    if (edit.value !== undefined) {
      next.type = edit.value ? edit.value.type : null
      next.v = edit.value ? edit.value.v : null
    }
    if (edit.format !== undefined) next.format = cleanFormat(edit.format)
    if (isBlankCell(next) && next.version === 0) this.cells.delete(k)
    else this.cells.set(k, next)
    this.changed()
  }

  /** Records server versions after a successful save. */
  applyVersions(list: { row: number; col: number; version: number }[]): void {
    for (const { row, col, version } of list) {
      const k = cellKey(row, col)
      const cur = this.cells.get(k)
      if (!cur) {
        if (version > 0) this.cells.set(k, { type: null, v: null, format: null, version })
        continue
      }
      cur.version = version
      if (version === 0 && isBlankCell(cur)) this.cells.delete(k)
    }
    this.changed()
  }

  /**
   * Merges server cells. Cells with unsaved local edits (`skip`) are left alone,
   * and older server copies never overwrite newer ones.
   */
  applyServerCells(list: CellDto[], skip?: (row: number, col: number) => boolean, force = false): void {
    for (const dto of list) {
      if (skip?.(dto.row, dto.col)) continue
      const k = cellKey(dto.row, dto.col)
      const cur = this.cells.get(k)
      if (!force && cur && cur.version > dto.version) continue
      const next = fromDto(dto)
      if (isBlankCell(next) && next.version === 0) this.cells.delete(k)
      else this.cells.set(k, next)
    }
    this.changed()
  }

  /** Replaces everything inside `range` with the server copy (except skipped cells). */
  replaceRange(range: CellRange, list: CellDto[], skip?: (row: number, col: number) => boolean): void {
    this.batch(() => {
      for (const k of [...this.cells.keys()]) {
        const [r, c] = k.split(':').map(Number)
        if (inRange(range, r, c) && !skip?.(r, c)) this.cells.delete(k)
      }
      this.applyServerCells(list, skip, true)
    })
  }

  clearAll(): void {
    this.cells.clear()
    this.loadedBlocks.clear()
    this.changed()
  }

  /** Highest row/col index with content (loaded cells only). */
  extent(): { maxRow: number; maxCol: number } {
    let maxRow = -1
    let maxCol = -1
    for (const [k, cell] of this.cells) {
      if (isBlankCell(cell)) continue
      const [r, c] = k.split(':').map(Number)
      if (r > maxRow) maxRow = r
      if (c > maxCol) maxCol = c
    }
    return { maxRow, maxCol }
  }

  batch(fn: () => void): void {
    this.batching++
    try {
      fn()
    } finally {
      this.batching--
      if (this.batching === 0 && this.dirty) this.emit()
    }
  }

  subscribe = (fn: Listener): (() => void) => {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  getTick = (): number => this.tick

  private changed(): void {
    if (this.batching > 0) {
      this.dirty = true
      return
    }
    this.emit()
  }

  private emit(): void {
    this.dirty = false
    this.evaluator.invalidate()
    this.tick++
    for (const fn of this.listeners) fn()
  }
}

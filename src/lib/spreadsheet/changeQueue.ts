import type { CellChange, CellFormat, CellValueInput } from '../../api/excelSheetTypes'
import { cellKey } from './types'

export interface PendingEdit {
  row: number
  col: number
  value?: CellValueInput | null
  format?: CellFormat | null
}

export interface OutgoingBatch {
  clientBatchId: string
  changes: CellChange[]
}

export const MAX_BATCH_CELLS = 2000

export function mergeEdits(older: PendingEdit, newer: PendingEdit): PendingEdit {
  return {
    row: newer.row,
    col: newer.col,
    ...(older.value !== undefined ? { value: older.value } : {}),
    ...(older.format !== undefined ? { format: older.format } : {}),
    ...(newer.value !== undefined ? { value: newer.value } : {}),
    ...(newer.format !== undefined ? { format: newer.format } : {}),
  }
}

/**
 * Coalesces local cell edits into batches with at most one request in flight.
 * A failed batch keeps its `clientBatchId` so the retry is idempotent on the server.
 */
export class ChangeQueue {
  private pending = new Map<string, PendingEdit>()
  private inFlight: { batch: OutgoingBatch; edits: PendingEdit[] } | null = null

  enqueue(edit: PendingEdit): void {
    const k = cellKey(edit.row, edit.col)
    const prev = this.pending.get(k)
    this.pending.set(k, prev ? mergeEdits(prev, edit) : { ...edit })
  }

  /** True if the cell has an unsaved edit (queued or being sent). */
  has(row: number, col: number): boolean {
    const k = cellKey(row, col)
    return this.pending.has(k) || !!this.inFlight?.edits.some((e) => e.row === row && e.col === col)
  }

  get pendingCount(): number {
    return this.pending.size
  }

  get busy(): boolean {
    return this.inFlight !== null
  }

  get idle(): boolean {
    return this.pending.size === 0 && this.inFlight === null
  }

  /** The batch currently being sent (for retries). */
  current(): OutgoingBatch | null {
    return this.inFlight?.batch ?? null
  }

  currentEdits(): PendingEdit[] {
    return this.inFlight?.edits ?? []
  }

  /** Starts a new batch from queued edits. Returns null when a batch is already in flight or nothing is queued. */
  take(baseVersion: (row: number, col: number) => number, newId: () => string, max = MAX_BATCH_CELLS): OutgoingBatch | null {
    if (this.inFlight || this.pending.size === 0) return null
    const edits: PendingEdit[] = []
    for (const [k, e] of this.pending) {
      if (edits.length >= max) break
      edits.push(e)
      this.pending.delete(k)
    }
    const batch: OutgoingBatch = {
      clientBatchId: newId(),
      changes: edits.map((e) => ({
        row: e.row,
        col: e.col,
        baseVersion: baseVersion(e.row, e.col),
        ...(e.value !== undefined ? { value: e.value } : {}),
        ...(e.format !== undefined ? { format: e.format } : {}),
      })),
    }
    this.inFlight = { batch, edits }
    return batch
  }

  ack(): void {
    this.inFlight = null
  }

  /**
   * Puts in-flight edits back in the queue (optionally only those matching `keep`),
   * underneath any newer edits made to the same cells meanwhile.
   */
  requeueInFlight(keep: (e: PendingEdit) => boolean = () => true): PendingEdit[] {
    const edits = this.inFlight?.edits ?? []
    this.inFlight = null
    const dropped: PendingEdit[] = []
    for (const e of edits) {
      if (!keep(e)) {
        dropped.push(e)
        continue
      }
      const k = cellKey(e.row, e.col)
      const newer = this.pending.get(k)
      this.pending.set(k, newer ? mergeEdits(e, newer) : e)
    }
    return dropped
  }

  /** Removes and returns the queued (not in-flight) edit for a cell. */
  extract(row: number, col: number): PendingEdit | undefined {
    const k = cellKey(row, col)
    const e = this.pending.get(k)
    this.pending.delete(k)
    return e
  }

  clear(): void {
    this.pending.clear()
    this.inFlight = null
  }
}

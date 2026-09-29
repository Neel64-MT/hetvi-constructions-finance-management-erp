import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react'
import { ApiError } from '../../../api/client'
import type { BatchResult, CellDto } from '../../../api/excelSheetTypes'
import { spreadsheetConflictOf, updateCells } from '../../../api/resources/excelSheets'
import { messageFromApi } from '../../../lib/apiErrors'
import { ChangeQueue, mergeEdits, type PendingEdit } from '../../../lib/spreadsheet/changeQueue'
import type { SheetStore } from '../../../lib/spreadsheet/sheetStore'
import { cellKey } from '../../../lib/spreadsheet/types'
import { uuid } from '../../../lib/spreadsheet/uuid'

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error' | 'offline'

export const DEBOUNCE_MS = 800
export const MAX_WAIT_MS = 3000
const MAX_BACKOFF_MS = 30_000

export interface CellConflict {
  mine: PendingEdit[]
  theirs: CellDto[]
}

interface Args {
  spreadsheetId: string
  sheetId: string
  store: SheetStore
  revisionRef: MutableRefObject<number>
  structureVersionRef: MutableRefObject<number>
  onSaved: (res: BatchResult) => void
  onConflict: (c: CellConflict) => void
  onStructureConflict: () => void
  onFatal: (message: string) => void
  onRejected: (message: string) => void
}

export function backoffDelay(failures: number): number {
  return Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.max(0, failures - 1))
}

/**
 * Debounced, batched autosave: edits are coalesced for DEBOUNCE_MS (max MAX_WAIT_MS),
 * one request is in flight at a time, and failed batches retry with backoff using the
 * same clientBatchId so the server applies them at most once.
 */
export function useAutosave(args: Args) {
  const queue = useMemo(() => new ChangeQueue(), [])
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [retryAt, setRetryAt] = useState<number | null>(null)
  const argsRef = useRef(args)
  argsRef.current = args

  const debounceTimer = useRef<number | null>(null)
  const maxWaitTimer = useRef<number | null>(null)
  const retryTimer = useRef<number | null>(null)
  const running = useRef<Promise<void> | null>(null)
  const failures = useRef(0)
  const stopped = useRef(false)
  const kickRef = useRef<() => Promise<void>>(async () => undefined)

  const clearTimers = () => {
    for (const t of [debounceTimer, maxWaitTimer, retryTimer]) {
      if (t.current !== null) window.clearTimeout(t.current)
      t.current = null
    }
  }

  const refreshStatus = useCallback(() => {
    if (retryTimer.current !== null) return
    setStatus(queue.idle ? 'saved' : queue.busy ? 'saving' : 'pending')
  }, [queue])

  const sendLoop = useCallback(async (): Promise<void> => {
    const a = () => argsRef.current
    while (!stopped.current) {
      const batch = queue.current() ?? queue.take((r, c) => a().store.version(r, c), uuid)
      if (!batch) break
      setStatus('saving')
      try {
        const res = await updateCells(a().spreadsheetId, a().sheetId, {
          clientBatchId: batch.clientBatchId,
          structureVersion: a().structureVersionRef.current,
          changes: batch.changes,
        })
        queue.ack()
        failures.current = 0
        setRetryAt(null)
        a().store.applyVersions(res.cells)
        if (res.revision === a().revisionRef.current + 1) a().revisionRef.current = res.revision
        a().onSaved(res)
      } catch (e) {
        const conflict = spreadsheetConflictOf(e)
        if (conflict?.reason === 'CELL_CONFLICT') {
          const keys = new Set(conflict.cells.map((c) => cellKey(c.row, c.col)))
          const dropped = queue.requeueInFlight((edit) => !keys.has(cellKey(edit.row, edit.col)))
          const mine = dropped.map((d) => {
            const newer = queue.extract(d.row, d.col)
            return newer ? mergeEdits(d, newer) : d
          })
          a().onConflict({ mine, theirs: conflict.cells })
          continue
        }
        if (conflict?.reason === 'STRUCTURE_CHANGED') {
          queue.clear()
          a().onStructureConflict()
          break
        }
        const status = e instanceof ApiError ? e.status : 0
        if (status === 401 || status === 403 || status === 404) {
          queue.clear()
          a().onFatal(
            status === 401
              ? 'Your session expired. Sign in again to keep editing.'
              : messageFromApi(e, 'You no longer have permission to edit this spreadsheet.'),
          )
          break
        }
        if (status === 400 || status === 413 || status === 422) {
          queue.ack()
          a().onRejected(messageFromApi(e, 'Some changes were rejected by the server.'))
          continue
        }
        failures.current++
        const delay = backoffDelay(failures.current)
        setStatus(status === 0 ? 'offline' : 'error')
        setRetryAt(Date.now() + delay)
        retryTimer.current = window.setTimeout(() => {
          retryTimer.current = null
          void kickRef.current()
        }, delay)
        return
      }
    }
    refreshStatus()
  }, [queue, refreshStatus])

  const kick = useCallback(async (): Promise<void> => {
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current)
    if (maxWaitTimer.current !== null) window.clearTimeout(maxWaitTimer.current)
    debounceTimer.current = null
    maxWaitTimer.current = null
    if (running.current) {
      await running.current
      if (!queue.idle && retryTimer.current === null) return kick()
      return
    }
    const p = sendLoop().finally(() => {
      running.current = null
    })
    running.current = p
    await p
  }, [queue, sendLoop])
  kickRef.current = kick

  /** Call after enqueueing edits. */
  const schedule = useCallback(() => {
    if (retryTimer.current !== null) return
    setStatus((s) => (s === 'saving' ? s : 'pending'))
    if (debounceTimer.current !== null) window.clearTimeout(debounceTimer.current)
    debounceTimer.current = window.setTimeout(() => void kick(), DEBOUNCE_MS)
    if (maxWaitTimer.current === null) maxWaitTimer.current = window.setTimeout(() => void kick(), MAX_WAIT_MS)
  }, [kick])

  /** Sends everything now. Resolves true when all edits are saved. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (retryTimer.current !== null) {
      window.clearTimeout(retryTimer.current)
      retryTimer.current = null
    }
    await kick()
    return queue.idle
  }, [kick, queue])

  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (queue.idle) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [queue])

  useEffect(
    () => () => {
      clearTimers()
      if (!queue.idle) void kick()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- flush once on unmount
    [],
  )

  const stop = useCallback(() => {
    stopped.current = true
    clearTimers()
  }, [])

  return { queue, status, retryAt, schedule, flush, stop }
}

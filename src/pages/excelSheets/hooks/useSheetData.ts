import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ChangesResult, SheetDto } from '../../../api/excelSheetTypes'
import { getChanges, readCells } from '../../../api/resources/excelSheets'
import { messageFromApi } from '../../../lib/apiErrors'
import { SheetStore } from '../../../lib/spreadsheet/sheetStore'

const RANGE_READ_MAX_CELLS = 100_000
/** Load every block up front when the sheet needs at most this many requests (keeps formulas complete). */
const EAGER_BLOCK_LIMIT = 20
export const POLL_INTERVAL_MS = 15_000

export function blockRowsFor(columnCount: number): number {
  return Math.max(50, Math.min(1000, Math.floor(RANGE_READ_MAX_CELLS / Math.max(1, columnCount))))
}

interface Args {
  spreadsheetId: string
  sheet: SheetDto
  /** Cells with unsaved local edits; server copies must not overwrite them. */
  isLocal: (row: number, col: number) => boolean
  /** Poll saw a different row/column count or sheet settings version. */
  onRemoteSheetChange: (res: ChangesResult) => void
  /** Rows/columns were inserted or deleted by someone else. */
  onRemoteStructureChange: () => void
}

export function useSheetData({ spreadsheetId, sheet, isLocal, onRemoteSheetChange, onRemoteStructureChange }: Args) {
  const store = useMemo(() => new SheetStore(), [])
  const tick = useSyncExternalStore(store.subscribe, store.getTick)
  const revisionRef = useRef(sheet.revision)
  const structureVersionRef = useRef(sheet.structureVersion)
  const sheetRef = useRef(sheet)
  sheetRef.current = sheet
  const isLocalRef = useRef(isLocal)
  isLocalRef.current = isLocal
  const callbacks = useRef({ onRemoteSheetChange, onRemoteStructureChange })
  callbacks.current = { onRemoteSheetChange, onRemoteStructureChange }

  const inflight = useRef(new Map<number, Promise<void>>())
  const generation = useRef(0)
  const pollingRef = useRef(false)
  const [initialLoading, setInitialLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  const skip = useCallback((r: number, c: number) => isLocalRef.current(r, c), [])

  const loadBlock = useCallback(
    (block: number): Promise<void> => {
      if (store.loadedBlocks.has(block)) return Promise.resolve()
      const existing = inflight.current.get(block)
      if (existing) return existing
      const { rowCount, columnCount } = sheetRef.current
      const size = blockRowsFor(columnCount)
      const r1 = block * size
      if (r1 >= rowCount) return Promise.resolve()
      const range = { r1, c1: 0, r2: Math.min(rowCount - 1, r1 + size - 1), c2: Math.max(0, columnCount - 1) }
      const gen = generation.current
      const p = readCells(spreadsheetId, sheetRef.current.id, range)
        .then((res) => {
          if (gen !== generation.current) return
          store.replaceRange(range, res.cells, skip)
          store.loadedBlocks.add(block)
          setLoadError(null)
        })
        .catch((e) => {
          if (gen === generation.current) setLoadError(messageFromApi(e, 'Could not load cells'))
        })
        .finally(() => {
          inflight.current.delete(block)
        })
      inflight.current.set(block, p)
      return p
    },
    [spreadsheetId, store, skip],
  )

  const ensureRows = useCallback(
    (r1: number, r2: number) => {
      const size = blockRowsFor(sheetRef.current.columnCount)
      const first = Math.max(0, Math.floor(r1 / size))
      const last = Math.floor(Math.max(r1, r2) / size)
      return Promise.all(Array.from({ length: last - first + 1 }, (_, i) => loadBlock(first + i))).then(() => undefined)
    },
    [loadBlock],
  )

  const loadAllIfSmall = useCallback(async () => {
    const { rowCount, columnCount } = sheetRef.current
    const blocks = Math.ceil(rowCount / blockRowsFor(columnCount))
    if (blocks > EAGER_BLOCK_LIMIT) return
    for (let b = 0; b < blocks; b++) await loadBlock(b)
  }, [loadBlock])

  /** Drops everything and reloads (after structure changes). */
  const resetAndLoad = useCallback(
    async (r1: number, r2: number, nextSheet?: SheetDto) => {
      if (nextSheet) {
        sheetRef.current = nextSheet
        revisionRef.current = nextSheet.revision
        structureVersionRef.current = nextSheet.structureVersion
      }
      generation.current++
      inflight.current.clear()
      store.clearAll()
      await ensureRows(r1, r2)
      void loadAllIfSmall()
    },
    [ensureRows, loadAllIfSmall, store],
  )

  /** Re-fetches every loaded block, keeping local unsaved edits. */
  const reloadLoaded = useCallback(async () => {
    const blocks = [...store.loadedBlocks]
    store.loadedBlocks.clear()
    await Promise.all(blocks.map((b) => loadBlock(b)))
  }, [loadBlock, store])

  const poll = useCallback(async () => {
    if (pollingRef.current || document.visibilityState !== 'visible') return
    pollingRef.current = true
    try {
      const res = await getChanges(spreadsheetId, sheetRef.current.id, revisionRef.current)
      if (res.structureVersion !== structureVersionRef.current) {
        callbacks.current.onRemoteStructureChange()
        return
      }
      const cur = sheetRef.current
      const grewCols = res.columnCount > cur.columnCount
      if (res.rowCount !== cur.rowCount || res.columnCount !== cur.columnCount || res.version !== cur.version) {
        sheetRef.current = { ...cur, rowCount: res.rowCount, columnCount: res.columnCount }
        callbacks.current.onRemoteSheetChange(res)
      }
      if (res.resync || grewCols) await reloadLoaded()
      else store.applyServerCells(res.cells, skip)
      if (res.revision > revisionRef.current) revisionRef.current = res.revision
    } catch {
      // Polling is best-effort; the next tick retries.
    } finally {
      pollingRef.current = false
    }
  }, [reloadLoaded, skip, spreadsheetId, store])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      await ensureRows(0, 199)
      if (cancelled) return
      setInitialLoading(false)
      void loadAllIfSmall()
    })()
    return () => {
      cancelled = true
    }
  }, [ensureRows, loadAllIfSmall])

  useEffect(() => {
    const id = window.setInterval(() => void poll(), POLL_INTERVAL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') void poll()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [poll])

  return {
    store,
    tick,
    revisionRef,
    structureVersionRef,
    initialLoading,
    loadError,
    ensureRows,
    reloadLoaded,
    resetAndLoad,
    poll,
  }
}

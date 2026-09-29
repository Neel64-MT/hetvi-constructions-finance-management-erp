import { useCallback, useMemo, useState } from 'react'
import { UndoStack, type HistoryEntry } from '../../../lib/spreadsheet/history'

export function useUndoRedo() {
  const stack = useMemo(() => new UndoStack(100), [])
  const [, setVersion] = useState(0)
  const bump = useCallback(() => setVersion((v) => v + 1), [])

  const push = useCallback((e: HistoryEntry) => {
    stack.push(e)
    bump()
  }, [bump, stack])

  const undo = useCallback(() => {
    const e = stack.undo()
    bump()
    return e
  }, [bump, stack])

  const redo = useCallback(() => {
    const e = stack.redo()
    bump()
    return e
  }, [bump, stack])

  const clear = useCallback(() => {
    stack.clear()
    bump()
  }, [bump, stack])

  return { push, undo, redo, clear, canUndo: stack.canUndo, canRedo: stack.canRedo }
}

import { useEffect, useState } from 'react'

export const FILTER_DEBOUNCE_MS = 1000

/** Returns a debounced copy of `value`, updated after `delayMs` of stability. */
export function useDebouncedValue<T>(value: T, delayMs = FILTER_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value)

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])

  return debounced
}

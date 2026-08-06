type SessionExpiredHandler = () => void

let handler: SessionExpiredHandler | null = null
let notifying = false

/** Register a single handler (AuthContext) to clear user state on final 401. */
export function registerSessionExpiredHandler(fn: SessionExpiredHandler | null): void {
  handler = fn
}

/** Called by the API client after access token clear when refresh fails. */
export function notifySessionExpired(): void {
  if (notifying) return
  notifying = true
  try {
    handler?.()
  } finally {
    // Allow a later session-expiry after the user logs in again.
    queueMicrotask(() => {
      notifying = false
    })
  }
}

import { ApiError } from '../api/client'
import type { FieldValidationError } from '../api/types'

export function fieldErrorsFromApi(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.errors) {
    return conflictFieldErrors(err)
  }
  const raw = err.errors
  if (Array.isArray(raw)) {
    const out: Record<string, string> = {}
    for (const item of raw as FieldValidationError[]) {
      if (item?.field && item?.message) out[item.field] = item.message
    }
    if (Object.keys(out).length) return out
  }

  // Conflict / business errors: { code, details: { billNumber: ... } }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const details = (raw as { details?: Record<string, unknown> }).details
    if (details && typeof details === 'object' && 'billNumber' in details) {
      return { billNumber: err.message || 'Bill number already exists' }
    }
  }

  return conflictFieldErrors(err)
}

function conflictFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {}
  if (err.status === 409 && /bill number/i.test(err.message)) {
    return { billNumber: err.message || 'Bill number already exists' }
  }
  return {}
}

/** True for bare client messages like "Request failed (500)". */
function isGenericStatusMessage(msg: string): boolean {
  return /^Request failed \(\d+\)$/i.test(msg.trim())
}

/**
 * User-facing API error text. Never surfaces raw "Request failed (500)" status strings.
 */
export function messageFromApi(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof ApiError) {
    const msg = (err.message || '').trim()
    if (!msg || isGenericStatusMessage(msg)) {
      if (err.status === 0) {
        return 'Unable to reach the API. Check that the backend is running on port 3000.'
      }
      if (err.status >= 500) {
        return fallback === 'Request failed'
          ? 'Something went wrong. Please try again later.'
          : fallback
      }
      return fallback
    }
    return msg
  }
  if (err instanceof Error) {
    const msg = err.message || fallback
    // Never surface raw JSON/HTML parse noise to the user
    if (/Unexpected token|is not valid JSON|<!DOCTYPE/i.test(msg)) {
      return 'Unable to reach the API. Check that the backend is running on port 3000.'
    }
    if (isGenericStatusMessage(msg)) {
      return fallback === 'Request failed'
        ? 'Something went wrong. Please try again later.'
        : fallback
    }
    return msg
  }
  return fallback
}

/** Login-specific copy: never show "Validation failed" for bad credentials. */
export function loginErrorMessage(err: unknown): string {
  const credentialsMsg = 'Incorrect Email Id or Password'
  if (err instanceof ApiError) {
    if (err.status === 0) {
      return 'Unable to reach the API. Check that the backend is running on port 3000.'
    }
    if (err.status >= 500) {
      return 'Unable to sign in right now. Please try again later.'
    }
    // 401 auth failure, 403 lockout/forbidden, 422 body validation — all look like bad credentials
    if (err.status === 401 || err.status === 403 || err.status === 422) {
      return credentialsMsg
    }
    const msg = (err.message || '').trim()
    if (/validation failed/i.test(msg) || /invalid email or password/i.test(msg)) {
      return credentialsMsg
    }
    if (msg && !isGenericStatusMessage(msg)) return msg
    return credentialsMsg
  }
  return messageFromApi(err, credentialsMsg)
}

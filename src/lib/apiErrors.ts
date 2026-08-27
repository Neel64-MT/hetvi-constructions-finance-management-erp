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
  if (err.status === 409 && /email/i.test(err.message)) {
    return { email: err.message || 'This email is already taken' }
  }
  if (err.status === 409 && err.errors && typeof err.errors === 'object' && !Array.isArray(err.errors)) {
    const details = (err.errors as { details?: { field?: string } }).details
    if (details?.field === 'email') {
      return { email: err.message || 'This email is already taken' }
    }
  }
  return {}
}

/** True for bare client messages like "Request failed (500)". */
function isGenericStatusMessage(msg: string): boolean {
  return /^Request failed \(\d+\)$/i.test(msg.trim())
}

/** Backend / infrastructure messages that should not be shown verbatim to users. */
function isInternalErrorMessage(msg: string): boolean {
  const m = msg.trim()
  return (
    /^database operation failed$/i.test(m) ||
    /^internal server error$/i.test(m) ||
    /^server error/i.test(m)
  )
}

function validationMessagesFromApi(err: ApiError): string | null {
  const raw = err.errors
  if (Array.isArray(raw)) {
    const items = raw as FieldValidationError[]
    const messages = items.map((item) => item?.message).filter(Boolean) as string[]
    if (messages.length) return messages.join(' ')
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const nested = (raw as { details?: unknown }).details
    if (Array.isArray(nested)) {
      const messages = (nested as FieldValidationError[])
        .map((item) => item?.message)
        .filter(Boolean) as string[]
      if (messages.length) return messages.join(' ')
    }
  }
  return null
}

/** Replace technical import error text with user-friendly copy. */
export function sanitizeImportErrorMessage(
  msg: string | undefined | null,
  fallback: string,
): string {
  const trimmed = (msg ?? '').trim()
  if (!trimmed || isInternalErrorMessage(trimmed) || isGenericStatusMessage(trimmed)) {
    return fallback
  }
  return trimmed
}

/**
 * User-facing message for Excel import uploads (cash/bank register).
 * Prefers field-level validation details; hides infrastructure errors.
 */
export function importUploadErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    const fieldMsg = validationMessagesFromApi(err)
    if (fieldMsg) return fieldMsg

    const msg = (err.message || '').trim()
    if (!msg || isGenericStatusMessage(msg) || isInternalErrorMessage(msg)) {
      if (err.status === 0) {
        return 'Unable to reach the server. Check your connection and try again.'
      }
      if (err.status === 409) {
        return msg && !isInternalErrorMessage(msg)
          ? msg
          : 'An import is already in progress. Wait for it to finish before uploading again.'
      }
      if (err.status >= 500 || err.status === 503) {
        return fallback
      }
      return fallback
    }
    return msg
  }
  return sanitizeImportErrorMessage(
    err instanceof Error ? err.message : undefined,
    messageFromApi(err, fallback),
  )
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

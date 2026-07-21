import { getApiBaseUrl, isApiEnabled } from '../config/env'
import type { ApiEnvelope } from './types'
import { clearAccessToken, getAccessToken, setAccessToken } from './token'

export class ApiError extends Error {
  readonly status: number
  readonly errors: unknown

  constructor(message: string, status: number, errors: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.errors = errors
  }
}

type RequestOptions = Omit<RequestInit, 'body'> & {
  body?: unknown
  auth?: boolean
  credentialsMode?: RequestCredentials
}

async function parseEnvelope<T>(res: Response): Promise<ApiEnvelope<T>> {
  const contentType = res.headers.get('content-type') ?? ''
  const raw = await res.text()

  if (!raw.trim()) {
    throw new ApiError(
      res.ok ? 'Empty response from server' : `Request failed (${res.status})`,
      res.status,
    )
  }

  const trimmed = raw.trimStart()
  if (!contentType.includes('application/json') && trimmed.startsWith('<')) {
    // Express default HTML error pages (when error middleware is miswired)
    const conflictMatch = raw.match(/ConflictError:\s*([^\n<]+)/i)
    if (conflictMatch?.[1] || res.status === 409) {
      throw new ApiError(
        conflictMatch?.[1]?.trim() || 'Conflict',
        res.status || 409,
        { code: 'CONFLICT' },
      )
    }
    throw new ApiError(
      res.status >= 500
        ? 'Server error. Please try again later.'
        : 'Unable to reach the API. Check that the backend is running on port 3000.',
      res.status || 0,
    )
  }

  let json: ApiEnvelope<T>
  try {
    json = JSON.parse(raw) as ApiEnvelope<T>
  } catch {
    const conflictMatch = raw.match(/ConflictError:\s*([^\n<]+)/i)
    if (conflictMatch?.[1] || res.status === 409) {
      throw new ApiError(
        conflictMatch?.[1]?.trim() || 'Conflict',
        res.status || 409,
        { code: 'CONFLICT' },
      )
    }
    throw new ApiError(
      'Unable to reach the API. Check that the backend is running on port 3000.',
      res.status || 0,
    )
  }

  if (!json.success) {
    throw new ApiError(json.message || 'Request failed', res.status, json.errors)
  }
  return json
}

async function refreshAccessToken(): Promise<boolean> {
  const base = getApiBaseUrl()
  if (!base) return false
  try {
    const res = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
    if (!res.ok) {
      clearAccessToken()
      return false
    }
    const body = await parseEnvelope<{ accessToken: string }>(res)
    setAccessToken(body.data.accessToken)
    return true
  } catch {
    clearAccessToken()
    return false
  }
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isApiEnabled()) {
    throw new ApiError('API is not configured', 0)
  }
  const base = getApiBaseUrl()
  const url = path.startsWith('http') ? path : `${base}${path.startsWith('/') ? path : `/${path}`}`

  const headers = new Headers(options.headers)
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const useAuth = options.auth !== false
  if (useAuth) {
    const token = getAccessToken()
    if (token) headers.set('Authorization', `Bearer ${token}`)
  }

  const init: RequestInit = {
    ...options,
    headers,
    credentials: options.credentialsMode ?? (path.includes('/auth/refresh') || path.includes('/auth/logout') ? 'include' : 'same-origin'),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  }

  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
  }

  if (res.status === 401 && useAuth && !path.includes('/auth/refresh')) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      const retryHeaders = new Headers(init.headers)
      const token = getAccessToken()
      if (token) retryHeaders.set('Authorization', `Bearer ${token}`)
      try {
        res = await fetch(url, { ...init, headers: retryHeaders })
      } catch {
        throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
      }
    }
  }

  if (res.status === 401 && useAuth) {
    clearAccessToken()
    throw new ApiError('Session expired', 401)
  }

  const envelope = await parseEnvelope<T>(res)
  if (!res.ok) {
    throw new ApiError(envelope.message || 'Request failed', res.status, envelope.errors)
  }
  return envelope.data
}

export async function apiLogout(): Promise<void> {
  if (!isApiEnabled()) return
  try {
    await apiRequest<null>('/auth/logout', { method: 'POST', auth: true, credentialsMode: 'include' })
  } finally {
    clearAccessToken()
  }
}

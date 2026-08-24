import { getApiBaseUrl, isApiEnabled } from '../config/env'
import { filenameFromContentDisposition } from '../lib/downloadBlob'
import type { ApiEnvelope } from './types'
import { notifySessionExpired } from './sessionEvents'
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
  /** HTTP statuses that still return envelope data when success is true (e.g. health 503). */
  allowStatuses?: number[]
}

export type UploadOptions = {
  auth?: boolean
  module?: string
  onProgress?: (pct: number) => void
  signal?: AbortSignal
}

export type DownloadResult = {
  blob: Blob
  filename?: string
  contentType: string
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

async function parseErrorFromResponse(res: Response): Promise<never> {
  const contentType = res.headers.get('content-type') ?? ''
  try {
    if (contentType.includes('application/json')) {
      const json = (await res.json()) as ApiEnvelope<unknown>
      throw new ApiError(json.message || `Request failed (${res.status})`, res.status, json.errors)
    }
  } catch (e) {
    if (e instanceof ApiError) throw e
  }
  throw new ApiError(
    res.status >= 500
      ? 'Server error. Please try again later.'
      : `Request failed (${res.status})`,
    res.status,
  )
}

function resolveUrl(path: string): string {
  const base = getApiBaseUrl()
  return path.startsWith('http') ? path : `${base}${path.startsWith('/') ? path : `/${path}`}`
}

function expireSession(): void {
  clearAccessToken()
  notifySessionExpired()
}

let refreshInFlight: Promise<{ accessToken: string; user?: { id: string; name: string; email: string; role: string; permissions?: string[] } } | null> | null = null

/** Shared refresh — concurrent callers await the same in-flight request. */
export async function refreshSession(): Promise<{
  accessToken: string
  user?: { id: string; name: string; email: string; role: string; permissions?: string[] }
} | null> {
  if (refreshInFlight) return refreshInFlight
  refreshInFlight = doRefreshSession().finally(() => {
    refreshInFlight = null
  })
  return refreshInFlight
}

async function doRefreshSession(): Promise<{
  accessToken: string
  user?: { id: string; name: string; email: string; role: string; permissions?: string[] }
} | null> {
  const base = getApiBaseUrl()
  if (!base) return null
  try {
    const res = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
    })
    if (!res.ok) {
      clearAccessToken()
      return null
    }
    const body = await parseEnvelope<{
      accessToken: string
      user?: { id: string; name: string; email: string; role: string; permissions?: string[] }
    }>(res)
    setAccessToken(body.data.accessToken)
    return body.data
  } catch {
    clearAccessToken()
    return null
  }
}

async function refreshAccessToken(): Promise<boolean> {
  const data = await refreshSession()
  return data != null
}

function authHeaders(headers: Headers, useAuth: boolean): void {
  if (!useAuth) return
  const token = getAccessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (!isApiEnabled()) {
    throw new ApiError('API is not configured', 0)
  }
  const url = resolveUrl(path)

  const headers = new Headers(options.headers)
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const useAuth = options.auth !== false
  authHeaders(headers, useAuth)

  const init: RequestInit = {
    ...options,
    headers,
    credentials: options.credentialsMode ?? (path.includes('/auth/refresh') || path.includes('/auth/logout') ? 'include' : 'same-origin'),
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  }

  let res: Response
  try {
    res = await fetch(url, init)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
  }

  if (res.status === 401 && useAuth && !path.includes('/auth/refresh')) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      const retryHeaders = new Headers(init.headers)
      authHeaders(retryHeaders, true)
      try {
        res = await fetch(url, { ...init, headers: retryHeaders })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') throw e
        throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
      }
    }
  }

  if (res.status === 401 && useAuth) {
    expireSession()
    throw new ApiError('Session expired', 401)
  }

  const envelope = await parseEnvelope<T>(res)
  const allowed = options.allowStatuses?.includes(res.status)
  if (!res.ok && !allowed) {
    throw new ApiError(envelope.message || 'Request failed', res.status, envelope.errors)
  }
  return envelope.data
}

/**
 * Multipart upload. Does not set Content-Type (browser sets boundary).
 * Uses XHR when onProgress is provided so upload progress is available.
 */
export async function apiUpload<T>(
  path: string,
  formData: FormData,
  options: UploadOptions = {},
): Promise<T> {
  if (!isApiEnabled()) {
    throw new ApiError('API is not configured', 0)
  }

  let urlPath = path
  if (options.module) {
    const sep = path.includes('?') ? '&' : '?'
    urlPath = `${path}${sep}module=${encodeURIComponent(options.module)}`
  }
  const url = resolveUrl(urlPath)
  const useAuth = options.auth !== false

  if (options.onProgress) {
    return xhrUpload<T>(url, formData, useAuth, options.onProgress, options.signal)
  }

  const headers = new Headers()
  authHeaders(headers, useAuth)

  let res: Response
  try {
    res = await fetch(url, {
      method: 'POST',
      headers,
      body: formData,
      signal: options.signal,
      credentials: 'same-origin',
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
  }

  if (res.status === 401 && useAuth) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      const retryHeaders = new Headers()
      authHeaders(retryHeaders, true)
      try {
        res = await fetch(url, {
          method: 'POST',
          headers: retryHeaders,
          body: formData,
          signal: options.signal,
          credentials: 'same-origin',
        })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') throw e
        throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
      }
    }
  }

  if (res.status === 401 && useAuth) {
    expireSession()
    throw new ApiError('Session expired', 401)
  }

  if (!res.ok) {
    await parseErrorFromResponse(res)
  }

  const envelope = await parseEnvelope<T>(res)
  return envelope.data
}

function xhrUpload<T>(
  url: string,
  formData: FormData,
  useAuth: boolean,
  onProgress: (pct: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  const run = (retried: boolean): Promise<T> =>
    new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest()
      xhr.open('POST', url)
      if (useAuth) {
        const token = getAccessToken()
        if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
      }

      const onAbort = () => {
        xhr.abort()
        reject(new DOMException('Aborted', 'AbortError'))
      }
      signal?.addEventListener('abort', onAbort)

      xhr.upload.onprogress = (ev) => {
        if (!ev.lengthComputable) return
        onProgress(Math.round((ev.loaded / ev.total) * 100))
      }

      xhr.onload = async () => {
        signal?.removeEventListener('abort', onAbort)
        if (xhr.status === 401 && useAuth && !retried) {
          const refreshed = await refreshAccessToken()
          if (refreshed) {
            try {
              resolve(await run(true))
            } catch (e) {
              reject(e)
            }
            return
          }
          expireSession()
          reject(new ApiError('Session expired', 401))
          return
        }
        if (xhr.status === 401 && useAuth) {
          expireSession()
          reject(new ApiError('Session expired', 401))
          return
        }

        let json: ApiEnvelope<T>
        try {
          json = JSON.parse(xhr.responseText) as ApiEnvelope<T>
        } catch {
          reject(new ApiError(
            xhr.status >= 500
              ? 'Server error. Please try again later.'
              : 'Unable to reach the API. Check that the backend is running on port 3000.',
            xhr.status || 0,
          ))
          return
        }

        if (!json.success || xhr.status >= 400) {
          reject(new ApiError(json.message || `Request failed (${xhr.status})`, xhr.status, json.errors))
          return
        }
        onProgress(100)
        resolve(json.data)
      }

      xhr.onerror = () => {
        signal?.removeEventListener('abort', onAbort)
        reject(new ApiError('Network error. Check your connection and that the backend is running.', 0))
      }

      xhr.send(formData)
    })

  return run(false)
}

/** Binary download (exports, file download). Skips JSON envelope on success. */
export async function apiDownload(
  path: string,
  options: RequestOptions = {},
): Promise<DownloadResult> {
  if (!isApiEnabled()) {
    throw new ApiError('API is not configured', 0)
  }
  const url = resolveUrl(path)
  const headers = new Headers(options.headers)
  if (options.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  const useAuth = options.auth !== false
  authHeaders(headers, useAuth)

  const init: RequestInit = {
    method: options.method ?? (options.body !== undefined ? 'POST' : 'GET'),
    headers,
    credentials: options.credentialsMode ?? 'same-origin',
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options.signal,
  }

  let res: Response
  try {
    res = await fetch(url, init)
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
  }

  if (res.status === 401 && useAuth) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      const retryHeaders = new Headers(init.headers)
      authHeaders(retryHeaders, true)
      try {
        res = await fetch(url, { ...init, headers: retryHeaders })
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') throw e
        throw new ApiError('Network error. Check your connection and that the backend is running.', 0)
      }
    }
  }

  if (res.status === 401 && useAuth) {
    expireSession()
    throw new ApiError('Session expired', 401)
  }

  if (!res.ok) {
    await parseErrorFromResponse(res)
  }

  const blob = await res.blob()
  return {
    blob,
    filename: filenameFromContentDisposition(res.headers.get('Content-Disposition')),
    contentType: res.headers.get('Content-Type') ?? blob.type ?? 'application/octet-stream',
  }
}

export async function apiLogout(): Promise<void> {
  if (!isApiEnabled()) return
  try {
    await apiRequest<null>('/auth/logout', { method: 'POST', auth: true, credentialsMode: 'include' })
  } finally {
    clearAccessToken()
  }
}

import { apiRequest, apiLogout as _apiLogout, refreshSession } from './client'
import { setAccessToken } from './token'

export { _apiLogout as apiLogout }

export interface AuthUserPayload {
  id: string
  name: string
  email: string
  role: string
  permissions?: string[]
}

interface LoginData {
  accessToken: string
  expiresIn: string
  user: AuthUserPayload
}

export interface ForgotPasswordResult {
  message: string
  devToken?: string
}

export async function apiLogin(
  email: string,
  password: string,
  rememberMe = true,
): Promise<LoginData> {
  const data = await apiRequest<LoginData>('/auth/login', {
    method: 'POST',
    body: { email, password, rememberMe },
    auth: false,
    credentialsMode: 'include',
  })
  setAccessToken(data.accessToken)
  return data
}

export async function apiSignup(input: {
  name: string
  email: string
  password: string
  confirmPassword: string
}): Promise<LoginData> {
  const data = await apiRequest<LoginData>('/auth/signup', {
    method: 'POST',
    body: input,
    auth: false,
    credentialsMode: 'include',
  })
  setAccessToken(data.accessToken)
  return data
}

export async function apiFetchMe(): Promise<AuthUserPayload> {
  return apiRequest<AuthUserPayload>('/auth/me')
}

export async function apiUpdateMe(body: { email: string }): Promise<AuthUserPayload> {
  return apiRequest<AuthUserPayload>('/auth/me', {
    method: 'PATCH',
    body,
  })
}

/** Restore session via refresh cookie. Concurrent callers share one in-flight refresh. */
export async function tryRestoreSession(): Promise<AuthUserPayload | null> {
  const refreshed = await refreshSession()
  if (!refreshed?.accessToken) return null
  if (refreshed.user) return refreshed.user
  try {
    return await apiFetchMe()
  } catch {
    return null
  }
}

export async function apiForgotPassword(email: string): Promise<ForgotPasswordResult> {
  return apiRequest<ForgotPasswordResult>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
    auth: false,
  })
}

export async function apiResetPassword(input: {
  token: string
  password: string
  confirmPassword: string
}): Promise<null> {
  return apiRequest<null>('/auth/reset-password', {
    method: 'POST',
    body: input,
    auth: false,
  })
}

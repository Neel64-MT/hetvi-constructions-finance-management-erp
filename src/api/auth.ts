import { apiRequest, apiLogout as _apiLogout } from './client'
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

export async function apiLogin(email: string, password: string): Promise<LoginData> {
  const data = await apiRequest<LoginData>('/auth/login', {
    method: 'POST',
    body: { email, password },
    auth: false,
  })
  setAccessToken(data.accessToken)
  return data
}

export async function apiSignup(input: { name: string; email: string; password: string }): Promise<LoginData> {
  const data = await apiRequest<LoginData>('/auth/signup', {
    method: 'POST',
    body: input,
    auth: false,
  })
  setAccessToken(data.accessToken)
  return data
}

export async function apiFetchMe(): Promise<AuthUserPayload> {
  return apiRequest<AuthUserPayload>('/auth/me')
}

export async function tryRestoreSession(): Promise<AuthUserPayload | null> {
  try {
    const refreshed = await apiRequest<{ accessToken: string; user: AuthUserPayload }>('/auth/refresh', {
      method: 'POST',
      auth: false,
      credentialsMode: 'include',
    })
    setAccessToken(refreshed.accessToken)
    return refreshed.user
  } catch {
    return null
  }
}

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getCollection, insert, clearLocalBillData, update } from '../data/store'
import { isApiEnabled } from '../config/env'
import { apiFetchMe, apiLogin, apiLogout, apiSignup, apiUpdateMe, tryRestoreSession, type AuthUserPayload } from '../api/auth'
import { registerSessionExpiredHandler } from '../api/sessionEvents'
import { ApiError } from '../api/client'
import { syncMasterLookups } from '../data/masterLookupsSync'
import { messageFromApi, loginErrorMessage, fieldErrorsFromApi } from '../lib/apiErrors'

interface AuthUser {
  id: string
  name: string
  email: string
  role: string
  permissions?: string[]
}

interface AuthContextValue {
  user: AuthUser | null
  bootstrapping: boolean
  login: (email: string, password: string, rememberMe?: boolean) => Promise<{ ok: boolean; error?: string }>
  signup: (input: {
    name: string
    email: string
    password: string
    confirmPassword: string
  }) => Promise<{ ok: boolean; error?: string }>
  logout: () => Promise<void>
  /** Update signed-in user profile fields (email) and refresh local session. */
  updateProfile: (input: { email: string }) => Promise<{ ok: boolean; error?: string; fieldErrors?: Record<string, string> }>
}

const AuthContext = createContext<AuthContextValue | null>(null)
const STORAGE_KEY = 'finerp_auth_v1'
const DAY_MS = 86_400_000
const SESSION_TTL_MS = DAY_MS
const REMEMBER_TTL_MS = 30 * DAY_MS

interface StoredAuth {
  user: AuthUser
  rememberMe: boolean
  expiresAt: number
}

function isAuthUser(value: unknown): value is AuthUser {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    typeof v.id === 'string' &&
    typeof v.email === 'string' &&
    typeof v.name === 'string' &&
    typeof v.role === 'string'
  )
}

function parseStoredPayload(raw: string): StoredAuth | null {
  try {
    const parsed = JSON.parse(raw) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    const obj = parsed as Record<string, unknown>
    if (obj.user && typeof obj.rememberMe === 'boolean' && typeof obj.expiresAt === 'number') {
      if (!isAuthUser(obj.user)) return null
      return { user: obj.user, rememberMe: obj.rememberMe, expiresAt: obj.expiresAt }
    }
    if (isAuthUser(parsed)) {
      return { user: parsed, rememberMe: true, expiresAt: Date.now() + REMEMBER_TTL_MS }
    }
    return null
  } catch {
    return null
  }
}

function readStoredSession(): StoredAuth | null {
  try {
    const local = localStorage.getItem(STORAGE_KEY)
    if (local) {
      const stored = parseStoredPayload(local)
      if (stored) {
        if (stored.expiresAt <= Date.now()) {
          localStorage.removeItem(STORAGE_KEY)
          sessionStorage.removeItem(STORAGE_KEY)
          return null
        }
        sessionStorage.removeItem(STORAGE_KEY)
        return stored
      }
    }

    const session = sessionStorage.getItem(STORAGE_KEY)
    if (session) {
      const stored = parseStoredPayload(session)
      sessionStorage.removeItem(STORAGE_KEY)
      if (!stored || stored.expiresAt <= Date.now()) return null
      // Legacy sessionStorage meant Remember me was off — persist 1 day in localStorage.
      persistUser(stored.user, false)
      return {
        user: stored.user,
        rememberMe: false,
        expiresAt: Date.now() + SESSION_TTL_MS,
      }
    }
    return null
  } catch {
    return null
  }
}

function readStoredUser(): AuthUser | null {
  return readStoredSession()?.user ?? null
}

function hadRememberMePreference(): boolean {
  const stored = readStoredSession()
  if (stored) return stored.rememberMe
  return false
}

function persistUser(authUser: AuthUser, rememberMe: boolean) {
  const payload: StoredAuth = {
    user: authUser,
    rememberMe,
    expiresAt: Date.now() + (rememberMe ? REMEMBER_TTL_MS : SESSION_TTL_MS),
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  sessionStorage.removeItem(STORAGE_KEY)
}

function clearStoredUser() {
  localStorage.removeItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
}

function toAuthUser(u: AuthUserPayload): AuthUser {
  return { id: u.id, name: u.name, email: u.email, role: u.role, permissions: u.permissions }
}

async function hydrateUserFromApi(base: AuthUser): Promise<AuthUser> {
  try {
    const me = await apiFetchMe()
    return toAuthUser(me)
  } catch {
    return base
  }
}

async function afterApiLogin(user: AuthUser, rememberMe: boolean) {
  const hydrated = await hydrateUserFromApi(user)
  persistUser(hydrated, rememberMe)
  clearLocalBillData()
  await syncMasterLookups()
  return hydrated
}

function signupErrorMessage(e: unknown): string {
  if (e instanceof ApiError && e.status === 403) {
    return e.message || 'Public signup is disabled. Contact an administrator.'
  }
  return messageFromApi(e, 'Signup failed.')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiMode = isApiEnabled()
  const [user, setUser] = useState<AuthUser | null>(() => (apiMode ? null : readStoredUser()))
  const [bootstrapping, setBootstrapping] = useState(apiMode)

  useEffect(() => {
    if (!apiMode) return
    let cancelled = false
    ;(async () => {
      const rememberMe = hadRememberMePreference()
      const restored = await tryRestoreSession()
      if (cancelled) return
      if (restored) {
        let authUser = toAuthUser(restored)
        authUser = await hydrateUserFromApi(authUser)
        if (cancelled) return
        setUser(authUser)
        persistUser(authUser, rememberMe)
        clearLocalBillData()
        try {
          await syncMasterLookups()
        } catch {
          // Lookups failure must not drop an otherwise valid session
        }
      }
      if (!cancelled) setBootstrapping(false)
    })()
    return () => {
      cancelled = true
    }
  }, [apiMode])

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      setUser(null)
      clearStoredUser()
    })
    return () => registerSessionExpiredHandler(null)
  }, [])

  const login = useCallback<AuthContextValue['login']>(async (email, password, rememberMe = true) => {
    if (apiMode) {
      try {
        const data = await apiLogin(email, password, rememberMe)
        let authUser = toAuthUser(data.user)
        authUser = await afterApiLogin(authUser, rememberMe)
        setUser(authUser)
        return { ok: true }
      } catch (e) {
        return { ok: false, error: loginErrorMessage(e) }
      }
    }
    const match = getCollection('users').find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    )
    if (!match) return { ok: false, error: 'Incorrect Email Id or Password' }
    const authUser: AuthUser = { id: match.id, name: match.name, email: match.email, role: match.role }
    setUser(authUser)
    persistUser(authUser, rememberMe)
    return { ok: true }
  }, [apiMode])

  const signup = useCallback<AuthContextValue['signup']>(async ({ name, email, password, confirmPassword }) => {
    if (apiMode) {
      try {
        const data = await apiSignup({ name, email, password, confirmPassword })
        let authUser = toAuthUser(data.user)
        authUser = await afterApiLogin(authUser, true)
        setUser(authUser)
        return { ok: true }
      } catch (e) {
        return { ok: false, error: signupErrorMessage(e) }
      }
    }
    const trimmedEmail = email.trim().toLowerCase()
    const exists = getCollection('users').some((u) => u.email.toLowerCase() === trimmedEmail)
    if (exists) return { ok: false, error: 'An account with this email already exists.' }

    const created = insert('users', {
      name: name.trim(),
      email: trimmedEmail,
      password,
      role: 'user',
    })

    const authUser: AuthUser = {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
    }
    setUser(authUser)
    persistUser(authUser, true)
    return { ok: true }
  }, [apiMode])

  const logout = useCallback(async () => {
    if (apiMode) await apiLogout()
    setUser(null)
    clearStoredUser()
  }, [apiMode])

  const updateProfile = useCallback<AuthContextValue['updateProfile']>(async ({ email }) => {
    const trimmed = email.trim().toLowerCase()
    if (!trimmed) {
      return { ok: false, error: 'Email is required', fieldErrors: { email: 'Email is required' } }
    }
    if (apiMode) {
      try {
        const updated = await apiUpdateMe({ email: trimmed })
        const authUser = toAuthUser(updated)
        setUser(authUser)
        persistUser(authUser, hadRememberMePreference())
        return { ok: true }
      } catch (e) {
        return {
          ok: false,
          error: messageFromApi(e, 'Failed to update email'),
          fieldErrors: fieldErrorsFromApi(e),
        }
      }
    }
    if (!user) return { ok: false, error: 'Not signed in' }
    const taken = getCollection('users').some(
      (u) => u.id !== user.id && u.email.toLowerCase() === trimmed,
    )
    if (taken) {
      return {
        ok: false,
        error: 'This email is already taken by another user',
        fieldErrors: { email: 'This email is already taken by another user' },
      }
    }
    const authUser: AuthUser = { ...user, email: trimmed }
    setUser(authUser)
    persistUser(authUser, hadRememberMePreference())
    update('users', user.id, { email: trimmed })
    return { ok: true }
  }, [apiMode, user])

  const value = useMemo<AuthContextValue>(
    () => ({ user, bootstrapping, login, signup, logout, updateProfile }),
    [user, bootstrapping, login, signup, logout, updateProfile],
  )

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

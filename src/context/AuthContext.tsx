import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getCollection, insert, clearLocalBillData } from '../data/store'
import { isApiEnabled } from '../config/env'
import { apiFetchMe, apiLogin, apiLogout, apiSignup, tryRestoreSession, type AuthUserPayload } from '../api/auth'
import { registerSessionExpiredHandler } from '../api/sessionEvents'
import { ApiError } from '../api/client'
import { syncMasterLookups } from '../data/masterLookupsSync'
import { messageFromApi, loginErrorMessage } from '../lib/apiErrors'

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
}

const AuthContext = createContext<AuthContextValue | null>(null)
const STORAGE_KEY = 'finerp_auth_v1'

function readStoredUser(): AuthUser | null {
  try {
    const local = localStorage.getItem(STORAGE_KEY)
    if (local) return JSON.parse(local) as AuthUser
    const session = sessionStorage.getItem(STORAGE_KEY)
    if (session) return JSON.parse(session) as AuthUser
    return null
  } catch {
    return null
  }
}

/** Prefer localStorage (remember-me); fall back to sessionStorage. */
function hadRememberMePreference(): boolean {
  try {
    if (localStorage.getItem(STORAGE_KEY)) return true
    if (sessionStorage.getItem(STORAGE_KEY)) return false
  } catch {
    /* ignore */
  }
  // Cookie-only restore with no prior profile: treat as remember-me (refresh cookie may be long-lived).
  return true
}

function persistUser(authUser: AuthUser, rememberMe: boolean) {
  const payload = JSON.stringify(authUser)
  if (rememberMe) {
    localStorage.setItem(STORAGE_KEY, payload)
    sessionStorage.removeItem(STORAGE_KEY)
  } else {
    sessionStorage.setItem(STORAGE_KEY, payload)
    localStorage.removeItem(STORAGE_KEY)
  }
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
        setUser(authUser)
        persistUser(authUser, rememberMe)
        clearLocalBillData()
        await syncMasterLookups()
      }
      setBootstrapping(false)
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

  const login: AuthContextValue['login'] = async (email, password, rememberMe = true) => {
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
  }

  const signup: AuthContextValue['signup'] = async ({ name, email, password, confirmPassword }) => {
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
  }

  const logout: AuthContextValue['logout'] = async () => {
    if (apiMode) await apiLogout()
    setUser(null)
    clearStoredUser()
  }

  return (
    <AuthContext.Provider value={{ user, bootstrapping, login, signup, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

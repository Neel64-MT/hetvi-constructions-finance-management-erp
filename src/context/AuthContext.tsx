import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { getCollection, insert } from '../data/store'
import { isApiEnabled } from '../config/env'
import { apiLogin, apiLogout, apiSignup, tryRestoreSession, type AuthUserPayload } from '../api/auth'
import { syncBanksFromApi } from '../data/banksSync'

interface AuthUser {
  id: string
  name: string
  email: string
  role: string
}

interface AuthContextValue {
  user: AuthUser | null
  bootstrapping: boolean
  login: (email: string, password: string, rememberMe?: boolean) => Promise<{ ok: boolean; error?: string }>
  signup: (input: { name: string; email: string; password: string }) => Promise<{ ok: boolean; error?: string }>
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
  return { id: u.id, name: u.name, email: u.email, role: u.role }
}

async function afterApiLogin(user: AuthUser, rememberMe: boolean) {
  persistUser(user, rememberMe)
  await syncBanksFromApi()
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const apiMode = isApiEnabled()
  const [user, setUser] = useState<AuthUser | null>(() => (apiMode ? null : readStoredUser()))
  const [bootstrapping, setBootstrapping] = useState(apiMode)

  useEffect(() => {
    if (!apiMode) return
    let cancelled = false
    ;(async () => {
      const restored = await tryRestoreSession()
      if (cancelled) return
      if (restored) {
        const authUser = toAuthUser(restored)
        setUser(authUser)
        persistUser(authUser, true)
        await syncBanksFromApi()
      }
      setBootstrapping(false)
    })()
    return () => {
      cancelled = true
    }
  }, [apiMode])

  const login: AuthContextValue['login'] = async (email, password, rememberMe = true) => {
    if (apiMode) {
      try {
        const data = await apiLogin(email, password)
        const authUser = toAuthUser(data.user)
        setUser(authUser)
        await afterApiLogin(authUser, rememberMe)
        return { ok: true }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Invalid email or password.'
        return { ok: false, error: msg }
      }
    }
    const match = getCollection('users').find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    )
    if (!match) return { ok: false, error: 'Invalid email or password.' }
    const authUser: AuthUser = { id: match.id, name: match.name, email: match.email, role: match.role }
    setUser(authUser)
    persistUser(authUser, rememberMe)
    return { ok: true }
  }

  const signup: AuthContextValue['signup'] = async ({ name, email, password }) => {
    if (apiMode) {
      try {
        const data = await apiSignup({ name, email, password })
        const authUser = toAuthUser(data.user)
        setUser(authUser)
        await afterApiLogin(authUser, true)
        return { ok: true }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Signup failed.'
        return { ok: false, error: msg }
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

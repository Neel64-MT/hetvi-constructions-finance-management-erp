import { createContext, useContext, useState, type ReactNode } from 'react'
import { getCollection, insert } from '../data/store'

// Placeholder auth only (Section 0 / 14 — real roles are TBD).
interface AuthUser {
  id: string
  name: string
  email: string
  role: string
}

interface AuthContextValue {
  user: AuthUser | null
  login: (email: string, password: string, rememberMe?: boolean) => { ok: boolean; error?: string }
  signup: (input: { name: string; email: string; password: string }) => { ok: boolean; error?: string }
  logout: () => void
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => readStoredUser())

  const login: AuthContextValue['login'] = (email, password, rememberMe = true) => {
    const match = getCollection('users').find(
      (u) => u.email.toLowerCase() === email.trim().toLowerCase() && u.password === password,
    )
    if (!match) return { ok: false, error: 'Invalid email or password.' }
    const authUser: AuthUser = { id: match.id, name: match.name, email: match.email, role: match.role }
    setUser(authUser)
    persistUser(authUser, rememberMe)
    return { ok: true }
  }

  const signup: AuthContextValue['signup'] = ({ name, email, password }) => {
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

  const logout = () => {
    setUser(null)
    clearStoredUser()
  }

  return <AuthContext.Provider value={{ user, login, signup, logout }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

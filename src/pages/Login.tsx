import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LogIn, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { Field } from '../components/ui'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('admin@finerp.local')
  const [password, setPassword] = useState('admin123')
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Email and password are required.')
      return
    }
    const res = login(email, password, rememberMe)
    if (res.ok) navigate('/')
    else setError(res.error ?? 'Login failed')
  }

  return (
    <AuthShell>
      <form className="login-card" onSubmit={submit}>
        <div className="login-lockup" aria-label="Hetvi Construction Limited">
          <img className="login-lockup__mark" src={`${import.meta.env.BASE_URL}brand-mark.svg`} alt="" />
          <div className="login-lockup__text">Hetvi Construction Limited</div>
        </div>

        <h2>Welcome back</h2>
        <p className="muted">Sign in to your finance workspace.</p>

        <div className="stack" style={{ gap: 15 }}>
          <Field label="Email" required>
            <input
              className="input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (error) setError('')
              }}
              placeholder="you@company.com"
            />
          </Field>
          <Field label="Password" required error={error}>
            <input
              className="input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (error) setError('')
              }}
              placeholder="••••••••"
            />
          </Field>
          <label className="login-remember">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me</span>
          </label>
          <button className="btn btn--primary btn--block" type="submit" style={{ padding: 11 }}>
            <LogIn size={16} /> Sign in
          </button>
        </div>

        <p className="login-switch">
          Don&apos;t have an account? <Link to="/signup">Sign Up</Link>
        </p>

        <div className="login-hint">
          <ShieldCheck size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
          Placeholder auth (roles TBD). Demo login is pre-filled: <b>admin@finerp.local / admin123</b>
        </div>
      </form>
    </AuthShell>
  )
}

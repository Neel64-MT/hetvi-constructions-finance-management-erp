import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { PasswordInput } from '../components/PasswordInput'
import { Field } from '../components/ui'
import { useToast } from '../components/Toast'
import { isApiEnabled } from '../config/env'

export default function Login() {
  const { login } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const apiMode = isApiEnabled()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(true)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resetSuccess] = useState(() =>
    Boolean((location.state as { resetSuccess?: boolean } | null)?.resetSuccess),
  )

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email.trim() || !password) {
      const msg = 'Incorrect Email Id or Password'
      setError(msg)
      toast(msg, 'error')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const res = await login(email, password, rememberMe)
      if (res.ok) navigate('/')
      else {
        const msg = res.error || 'Incorrect Email Id or Password'
        setError(msg)
        toast(msg, 'error')
      }
    } finally {
      setSubmitting(false)
    }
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

        {resetSuccess && (
          <div className="login-hint" style={{ marginTop: 0, marginBottom: 4 }}>
            Password reset successful. You can sign in with your new password.
          </div>
        )}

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
          <Field label="Password" required>
            <PasswordInput
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (error) setError('')
              }}
              placeholder="••••••••"
            />
          </Field>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <label className="login-remember">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
              />
              <span>Remember me</span>
            </label>
            {apiMode && (
              <Link to="/forgot-password" className="login-forgot">
                Forgot password?
              </Link>
            )}
          </div>
          {/* {error && <span className="field__error">{error}</span>} */}
          <button
            className="btn btn--primary btn--block"
            type="submit"
            style={{ padding: 11 }}
            disabled={submitting}
          >
            <LogIn size={16} /> {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </div>

        <p className="login-switch">
          Don&apos;t have an account? <Link to="/signup">Sign Up</Link>
        </p>
      </form>
    </AuthShell>
  )
}

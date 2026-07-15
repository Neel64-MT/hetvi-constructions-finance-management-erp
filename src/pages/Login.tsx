import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { Field } from '../components/ui'

export default function Login() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('admin@finerp.local')
  const [password, setPassword] = useState('admin123')
  const [error, setError] = useState('')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const res = login(email, password)
    if (res.ok) navigate('/')
    else setError(res.error ?? 'Login failed')
  }

  return (
    <div className="login-shell">
      <div className="login-hero">
        <div className="login-hero__brand">
          <div className="brand__mark">F</div>
          <div className="brand__name">Fin<span>ERP</span></div>
        </div>
        <div>
          <h1 className="login-hero__title">Finance management, built for the field.</h1>
          <p className="login-hero__sub">Bank, cash and bill tracking across districts, sites, contractors and categories — replacing scattered Excel with one clickable system.</p>
        </div>
        <div className="login-hero__stats">
          <div className="login-hero__stat"><b>18</b><span>Districts</span></div>
          {/* <div className="login-hero__stat"><b>8–10</b><span>Bank accounts</span></div> */}
          <div className="login-hero__stat"><b>8000+</b><span>Villages</span></div>
        </div>
      </div>

      <div className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <h2>Welcome back</h2>
          <p className="muted">Sign in to your finance workspace.</p>

          <div className="stack" style={{ gap: 15 }}>
            <Field label="Email">
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </Field>
            <Field label="Password" error={error}>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>
            <button className="btn btn--primary btn--block" type="submit" style={{ padding: 11 }}><LogIn size={16} /> Sign in</button>
          </div>

          <div className="login-hint">
            <ShieldCheck size={14} style={{ verticalAlign: -2, marginRight: 4 }} />
            Placeholder auth (roles TBD). Demo login is pre-filled: <b>admin@finerp.local / admin123</b>
          </div>
        </form>
      </div>
    </div>
  )
}

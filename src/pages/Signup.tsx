import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import AuthShell from '../components/AuthShell'
import { PasswordInput } from '../components/PasswordInput'
import { Field } from '../components/ui'
import {
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '../lib/authValidation'

interface SignupForm {
  name: string
  email: string
  password: string
  confirmPassword: string
}

const emptyForm = (): SignupForm => ({
  name: '',
  email: '',
  password: '',
  confirmPassword: '',
})

export default function Signup() {
  const { signup } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState<SignupForm>(emptyForm)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const setField = <K extends keyof SignupForm>(key: K, value: SignupForm[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    if (errors[key]) setErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
    if (formError) setFormError('')
  }

  const validate = (f: SignupForm): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!f.name.trim()) e.name = 'Required'
    const emailErr = validateEmail(f.email)
    if (emailErr) e.email = emailErr
    const passwordErr = validatePassword(f.password)
    if (passwordErr) e.password = passwordErr
    const confirmErr = validateConfirmPassword(f.password, f.confirmPassword)
    if (confirmErr) e.confirmPassword = confirmErr
    return e
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors = validate(form)
    setErrors(nextErrors)
    setFormError('')
    if (Object.keys(nextErrors).length > 0) return

    setSubmitting(true)
    try {
      const res = await signup({
        name: form.name,
        email: form.email,
        password: form.password,
        confirmPassword: form.confirmPassword,
      })
      if (res.ok) navigate('/')
      else setFormError(res.error ?? 'Signup failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="login-lockup" aria-label="Hetvi Construction Limited">
          <img className="login-lockup__mark" src={`${import.meta.env.BASE_URL}brand-mark.svg`} alt="" />
          <div className="login-lockup__text">Hetvi Construction Limited</div>
        </div>

        <h2>Create account</h2>
        <p className="muted">Sign up for your finance workspace.</p>

        <div className="stack" style={{ gap: 15 }}>
          <Field label="Full Name" required error={errors.name}>
            <input
              className="input"
              type="text"
              autoComplete="name"
              value={form.name}
              onChange={(e) => setField('name', e.target.value)}
              placeholder="Your full name"
            />
          </Field>
          <Field label="Email" required error={errors.email}>
            <input
              className="input"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setField('email', e.target.value)}
              placeholder="you@company.com"
            />
          </Field>
          <Field label="Password" required error={errors.password}>
            <PasswordInput
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setField('password', e.target.value)}
              placeholder="••••••••"
            />
          </Field>
          <Field label="Confirm Password" required error={errors.confirmPassword || formError}>
            <PasswordInput
              autoComplete="new-password"
              value={form.confirmPassword}
              onChange={(e) => setField('confirmPassword', e.target.value)}
              placeholder="••••••••"
            />
          </Field>
          <button
            className="btn btn--primary btn--block"
            type="submit"
            style={{ padding: 11 }}
            disabled={submitting}
          >
            <UserPlus size={16} /> {submitting ? 'Signing up…' : 'Sign Up'}
          </button>
        </div>

        <p className="login-switch">
          Already have an account? <Link to="/login">Login</Link>
        </p>
      </form>
    </AuthShell>
  )
}

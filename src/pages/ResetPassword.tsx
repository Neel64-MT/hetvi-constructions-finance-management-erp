import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { LockKeyhole } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { PasswordInput } from '../components/PasswordInput'
import { Field } from '../components/ui'
import { apiResetPassword } from '../api/auth'
import { isApiEnabled } from '../config/env'
import { fieldErrorsFromApi, messageFromApi } from '../lib/apiErrors'
import {
  validateConfirmPassword,
  validatePassword,
} from '../lib/authValidation'

export default function ResetPassword() {
  const apiMode = isApiEnabled()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validate = (): Record<string, string> => {
    const e: Record<string, string> = {}
    if (!token) e.token = 'Reset token is missing or invalid.'
    const passwordErr = validatePassword(password)
    if (passwordErr) e.password = passwordErr
    const confirmErr = validateConfirmPassword(password, confirmPassword)
    if (confirmErr) e.confirmPassword = confirmErr
    return e
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormError('')
    const nextErrors = validate()
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    if (!apiMode) {
      setFormError('Password reset requires an API connection.')
      return
    }

    setSubmitting(true)
    try {
      await apiResetPassword({ token, password, confirmPassword })
      navigate('/login', { replace: true, state: { resetSuccess: true } })
    } catch (err) {
      const fieldErrs = fieldErrorsFromApi(err)
      if (Object.keys(fieldErrs).length > 0) setErrors(fieldErrs)
      else setFormError(messageFromApi(err, 'Unable to reset password.'))
    } finally {
      setSubmitting(false)
    }
  }

  if (!token) {
    return (
      <AuthShell>
        <div className="login-card">
          <div className="login-lockup" aria-label="Hetvi Construction Limited">
            <img className="login-lockup__mark" src="/brand-mark.svg" alt="" />
            <div className="login-lockup__text">Hetvi Construction Limited</div>
          </div>
          <h2>Reset password</h2>
          <p className="muted">This reset link is missing or invalid.</p>
          <p className="login-switch">
            <Link to="/forgot-password">Request a new link</Link>
            {' · '}
            <Link to="/login">Login</Link>
          </p>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="login-lockup" aria-label="Hetvi Construction Limited">
          <img className="login-lockup__mark" src="/brand-mark.svg" alt="" />
          <div className="login-lockup__text">Hetvi Construction Limited</div>
        </div>

        <h2>Reset password</h2>
        <p className="muted">Choose a new password for your account.</p>

        <div className="stack" style={{ gap: 15 }}>
          <Field label="New password" required error={errors.password}>
            <PasswordInput
              autoComplete="new-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value)
                if (errors.password) setErrors((prev) => {
                  const next = { ...prev }
                  delete next.password
                  return next
                })
              }}
              placeholder="••••••••"
            />
          </Field>
          <Field
            label="Confirm password"
            required
            error={errors.confirmPassword || errors.token || formError}
          >
            <PasswordInput
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                if (errors.confirmPassword || formError) {
                  setFormError('')
                  setErrors((prev) => {
                    const next = { ...prev }
                    delete next.confirmPassword
                    return next
                  })
                }
              }}
              placeholder="••••••••"
            />
          </Field>
          <button
            className="btn btn--primary btn--block"
            type="submit"
            style={{ padding: 11 }}
            disabled={submitting}
          >
            <LockKeyhole size={16} /> {submitting ? 'Saving…' : 'Reset password'}
          </button>
        </div>

        <p className="login-switch">
          <Link to="/login">Back to Login</Link>
        </p>
      </form>
    </AuthShell>
  )
}

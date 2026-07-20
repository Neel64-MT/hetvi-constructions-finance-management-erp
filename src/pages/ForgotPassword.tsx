import { useState } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import AuthShell from '../components/AuthShell'
import { Field } from '../components/ui'
import { apiForgotPassword } from '../api/auth'
import { isApiEnabled } from '../config/env'
import { messageFromApi } from '../lib/apiErrors'
import { validateEmail } from '../lib/authValidation'

export default function ForgotPassword() {
  const apiMode = isApiEnabled()
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [devToken, setDevToken] = useState<string | undefined>()

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSuccessMessage('')
    setDevToken(undefined)

    if (!apiMode) {
      setError('Password reset requires an API connection.')
      return
    }

    const emailErr = validateEmail(email)
    if (emailErr) {
      setError(emailErr)
      return
    }

    setSubmitting(true)
    try {
      const result = await apiForgotPassword(email.trim())
      setSuccessMessage(result.message)
      if (result.devToken) setDevToken(result.devToken)
    } catch (err) {
      setError(messageFromApi(err, 'Unable to request password reset.'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthShell>
      <form className="login-card" onSubmit={submit} noValidate>
        <div className="login-lockup" aria-label="Hetvi Construction Limited">
          <img className="login-lockup__mark" src="/brand-mark.svg" alt="" />
          <div className="login-lockup__text">Hetvi Construction Limited</div>
        </div>

        <h2>Forgot password</h2>
        <p className="muted">Enter your email and we&apos;ll send reset instructions.</p>

        {successMessage ? (
          <div className="stack" style={{ gap: 15 }}>
            <div className="login-hint">{successMessage}</div>
            {devToken && (
              <p className="login-switch" style={{ marginTop: 0 }}>
                <Link to={`/reset-password?token=${encodeURIComponent(devToken)}`}>
                  Open reset link (dev)
                </Link>
              </p>
            )}
            <p className="login-switch" style={{ marginTop: 0 }}>
              <Link to="/login">Back to Login</Link>
            </p>
          </div>
        ) : (
          <>
            <div className="stack" style={{ gap: 15 }}>
              <Field label="Email" required error={error}>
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
              <button
                className="btn btn--primary btn--block"
                type="submit"
                style={{ padding: 11 }}
                disabled={submitting}
              >
                <KeyRound size={16} /> {submitting ? 'Sending…' : 'Send reset link'}
              </button>
            </div>

            <p className="login-switch">
              Remember your password? <Link to="/login">Login</Link>
            </p>
          </>
        )}
      </form>
    </AuthShell>
  )
}

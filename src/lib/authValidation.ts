export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export const MIN_PASSWORD_LENGTH = 6

export function validateEmail(email: string): string | undefined {
  const trimmed = email.trim()
  if (!trimmed) return 'Required'
  if (!EMAIL_RE.test(trimmed)) return 'Enter a valid email'
  return undefined
}

export function validatePassword(password: string): string | undefined {
  if (!password) return 'Required'
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters`
  }
  return undefined
}

export function validateConfirmPassword(password: string, confirm: string): string | undefined {
  if (!confirm) return 'Required'
  if (password !== confirm) return 'Passwords do not match'
  return undefined
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Aligned with backend password policy (min 8 + upper + lower + digit). */
export const MIN_PASSWORD_LENGTH = 8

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
  if (password.length > 128) {
    return 'Password must be at most 128 characters'
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include an uppercase letter'
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include a lowercase letter'
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include a digit'
  }
  return undefined
}

export function validateConfirmPassword(password: string, confirm: string): string | undefined {
  if (!confirm) return 'Required'
  if (password !== confirm) return 'Passwords do not match'
  return undefined
}

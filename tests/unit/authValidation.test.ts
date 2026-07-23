import { describe, expect, it } from 'vitest'
import {
  MIN_PASSWORD_LENGTH,
  validateConfirmPassword,
  validateEmail,
  validatePassword,
} from '../../src/lib/authValidation'

describe('authValidation', () => {
  it('requires a valid email', () => {
    expect(validateEmail('')).toBe('Required')
    expect(validateEmail('not-an-email')).toBe('Enter a valid email')
    expect(validateEmail('user@example.com')).toBeUndefined()
  })

  it('enforces backend-aligned password complexity', () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(validatePassword('')).toBe('Required')
    expect(validatePassword('short')).toMatch(/at least 8/)
    expect(validatePassword('alllowercase1')).toMatch(/uppercase/)
    expect(validatePassword('ALLUPPERCASE1')).toMatch(/lowercase/)
    expect(validatePassword('NoDigitsHere')).toMatch(/digit/)
    expect(validatePassword('GoodPass1')).toBeUndefined()
  })

  it('checks confirm password match', () => {
    expect(validateConfirmPassword('GoodPass1', '')).toBe('Required')
    expect(validateConfirmPassword('GoodPass1', 'OtherPass1')).toBe('Passwords do not match')
    expect(validateConfirmPassword('GoodPass1', 'GoodPass1')).toBeUndefined()
  })
})

import { afterEach, describe, expect, it } from 'vitest'
import { clearAccessToken, getAccessToken, setAccessToken } from '../../src/api/token'

describe('access token memory store', () => {
  afterEach(() => {
    clearAccessToken()
  })

  it('stores and clears token in memory only', () => {
    expect(getAccessToken()).toBeNull()
    setAccessToken('jwt-test')
    expect(getAccessToken()).toBe('jwt-test')
    clearAccessToken()
    expect(getAccessToken()).toBeNull()
  })
})

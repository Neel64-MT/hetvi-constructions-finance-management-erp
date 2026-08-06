import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  notifySessionExpired,
  registerSessionExpiredHandler,
} from '../../src/api/sessionEvents'

describe('sessionEvents', () => {
  afterEach(() => {
    registerSessionExpiredHandler(null)
  })

  it('invokes registered handler once per notify', () => {
    const handler = vi.fn()
    registerSessionExpiredHandler(handler)
    notifySessionExpired()
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('does nothing when no handler is registered', () => {
    expect(() => notifySessionExpired()).not.toThrow()
  })
})

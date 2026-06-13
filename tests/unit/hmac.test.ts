import { createHmac } from 'node:crypto'
import { describe, it, expect } from 'vitest'

function computeHmac(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex')
}

describe('HMAC signing', () => {
  it('produces consistent signatures', () => {
    const secret = 'supersecret'
    const body = JSON.stringify({ id: 'abc', event_type: 'payment.completed', payload: {} })
    const sig1 = computeHmac(secret, body)
    const sig2 = computeHmac(secret, body)
    expect(sig1).toBe(sig2)
  })

  it('produces different signatures for different secrets', () => {
    const body = JSON.stringify({ id: 'abc' })
    expect(computeHmac('secret1', body)).not.toBe(computeHmac('secret2', body))
  })

  it('produces different signatures for different bodies', () => {
    const secret = 'mysecret'
    expect(computeHmac(secret, '{"a":1}')).not.toBe(computeHmac(secret, '{"a":2}'))
  })

  it('hex output is 64 chars (sha256)', () => {
    const sig = computeHmac('s', 'b')
    expect(sig).toHaveLength(64)
  })
})

import { describe, it, expect } from 'vitest'

const RETRY_DELAYS = [10_000, 30_000, 120_000, 600_000, 1_800_000]

function shouldAbandon(httpStatus: number | null, attemptNumber: number): boolean {
  if (httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 429) return true
  if (attemptNumber >= 5) return true
  return false
}

function nextDelay(attemptNumber: number): number {
  return RETRY_DELAYS[attemptNumber - 1] ?? 1_800_000
}

describe('Retry logic', () => {
  it('abandons immediately on 4xx (non-429)', () => {
    expect(shouldAbandon(404, 1)).toBe(true)
    expect(shouldAbandon(400, 1)).toBe(true)
    expect(shouldAbandon(422, 1)).toBe(true)
  })

  it('does not abandon on 429', () => {
    expect(shouldAbandon(429, 1)).toBe(false)
  })

  it('does not abandon on 5xx before 5 attempts', () => {
    expect(shouldAbandon(500, 1)).toBe(false)
    expect(shouldAbandon(503, 4)).toBe(false)
  })

  it('abandons after 5 attempts', () => {
    expect(shouldAbandon(500, 5)).toBe(true)
    expect(shouldAbandon(null, 5)).toBe(true)
  })

  it('retry delays follow exponential backoff spec', () => {
    expect(nextDelay(1)).toBe(10_000)
    expect(nextDelay(2)).toBe(30_000)
    expect(nextDelay(3)).toBe(120_000)
    expect(nextDelay(4)).toBe(600_000)
  })
})

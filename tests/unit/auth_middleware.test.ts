import { test } from 'vitest'
import { expect, describe, it, vi, beforeEach } from 'vitest'
import AuthMiddleware from '../../app/middleware/auth_middleware.js'

// Mock env
vi.mock('#start/env', () => ({
  default: { get: (key: string) => key === 'API_SECRET_KEY' ? 'test-secret' : '' }
}))

describe('AuthMiddleware', () => {
  function makeCtx(authHeader?: string) {
    const response = {
      _status: 200,
      _body: null as unknown,
      unauthorized(body: unknown) { this._status = 401; this._body = body; return this },
    }
    const request = { header: (name: string) => name === 'Authorization' ? authHeader : undefined }
    return { request, response } as any
  }

  it('returns 401 with no auth header', async () => {
    const mw = new AuthMiddleware()
    const ctx = makeCtx(undefined)
    const next = vi.fn()
    await mw.handle(ctx, next)
    expect(ctx.response._status).toBe(401)
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 401 with wrong token', async () => {
    const mw = new AuthMiddleware()
    const ctx = makeCtx('Bearer wrong-token')
    const next = vi.fn()
    await mw.handle(ctx, next)
    expect(ctx.response._status).toBe(401)
    expect(next).not.toHaveBeenCalled()
  })

  it('calls next with correct token', async () => {
    const mw = new AuthMiddleware()
    const ctx = makeCtx('Bearer test-secret')
    const next = vi.fn().mockResolvedValue(undefined)
    await mw.handle(ctx, next)
    expect(next).toHaveBeenCalledOnce()
  })

  it('returns 401 for missing Bearer prefix', async () => {
    const mw = new AuthMiddleware()
    const ctx = makeCtx('test-secret')
    const next = vi.fn()
    await mw.handle(ctx, next)
    expect(ctx.response._status).toBe(401)
  })
})

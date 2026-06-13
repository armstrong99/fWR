import env from '#start/env'

export default {
  name: 'webhook-relay',
  appKey: env.get('APP_KEY'),
  http: {
    generateRequestId: false,
    allowMethodSpoofing: false,
    trustProxy: false,
    qs: {
      parse: { depth: 5, parameterLimit: 1000, allowSparseArrays: false },
      stringify: { encode: false, arrayFormat: 'indices' as const },
    },
    cookie: {
      domain: '',
      path: '/',
      maxAge: '2h',
      httpOnly: true,
      secure: false,
      sameSite: 'lax' as const,
    },
  },
}

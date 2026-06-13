import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import env from '#start/env'

export default class AuthMiddleware {
  async handle({ request, response }: HttpContext, next: NextFn) {
    const authHeader = request.header('Authorization')
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return response.unauthorized({ error: 'Missing Authorization header' })
    }
    const token = authHeader.slice(7)
    if (token !== env.get('API_SECRET_KEY')) {
      return response.unauthorized({ error: 'Invalid API key' })
    }
    return next()
  }
}

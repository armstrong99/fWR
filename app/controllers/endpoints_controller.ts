import type { HttpContext } from '@adonisjs/core/http'
import WebhookEndpoint from '#models/webhook_endpoint'
import { createEndpointValidator } from '#validators/endpoint_validator'

export default class EndpointsController {
  async index({ request, response }: HttpContext) {
    const clientId = request.qs().client_id as string | undefined
    const query = WebhookEndpoint.query()
    if (clientId) {
      query.where('clientId', clientId).where('isActive', true)
    }
    const endpoints = await query.orderBy('createdAt', 'desc')
    return response.json(
      endpoints.map((e) => ({
        id: e.id,
        client_id: e.clientId,
        url: e.url,
        event_types: e.eventTypes,
        is_active: e.isActive,
        created_at: e.createdAt,
        updated_at: e.updatedAt,
      }))
    )
  }

  async store({ request, response }: HttpContext) {
    const data = await request.validateUsing(createEndpointValidator)
    const endpoint = await WebhookEndpoint.create({
      clientId: data.client_id,
      url: data.url,
      secretEncrypted: data.secret, // stored as-is; see DECISIONS.md
      eventTypes: data.event_types,
      isActive: true,
    })
    return response.status(201).json({
      id: endpoint.id,
      client_id: endpoint.clientId,
      url: endpoint.url,
      event_types: endpoint.eventTypes,
      is_active: endpoint.isActive,
      created_at: endpoint.createdAt,
      updated_at: endpoint.updatedAt,
    })
  }

  async destroy({ params, response }: HttpContext) {
    const endpoint = await WebhookEndpoint.findOrFail(params.id)
    await endpoint.merge({ isActive: false }).save()
    return response.json({ message: 'Endpoint deactivated', id: endpoint.id })
  }
}

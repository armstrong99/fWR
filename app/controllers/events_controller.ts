import type { HttpContext } from '@adonisjs/core/http'
import WebhookEndpoint from '#models/webhook_endpoint'
import WebhookDelivery from '#models/webhook_delivery'
import { createEventValidator } from '#validators/event_validator'
import { createDeliveryQueue } from '#services/queue_service'

export default class EventsController {
  async store({ request, response }: HttpContext) {
    const data = await request.validateUsing(createEventValidator)

    const endpoints = await WebhookEndpoint.query()
      .where('clientId', data.client_id)
      .where('isActive', true)
      .whereRaw('? = ANY(event_types)', [data.event_type])

    if (endpoints.length === 0) {
      return response.status(202).json({
        message: 'Accepted — no matching endpoints',
        queued: 0,
        delivery_ids: [],
      })
    }

    const queue = createDeliveryQueue()
    const deliveryIds: string[] = []

    for (const endpoint of endpoints) {
      const delivery = await WebhookDelivery.create({
        endpointId: endpoint.id,
        eventType: data.event_type,
        payload: data.payload as Record<string, unknown>,
        status: 'pending',
        attempts: 0,
      })
      await queue.add(
        'deliver',
        { deliveryId: delivery.id, endpointId: endpoint.id },
        { jobId: delivery.id }
      )
      deliveryIds.push(delivery.id)
    }

    await queue.close()

    return response.status(202).json({
      message: 'Accepted',
      queued: deliveryIds.length,
      delivery_ids: deliveryIds,
    })
  }
}

import type { HttpContext } from '@adonisjs/core/http'
import WebhookDelivery from '#models/webhook_delivery'
import { createDeliveryQueue } from '#services/queue_service'

export default class DeliveriesController {
  async index({ request, response }: HttpContext) {
    const { status, endpoint_id, page = 1, limit = 20 } = request.qs()

    const query = WebhookDelivery.query()
      .preload('endpoint')
      .orderBy('createdAt', 'desc')

    if (status) query.where('status', status)
    if (endpoint_id) query.where('endpointId', endpoint_id)

    const deliveries = await query.paginate(page, limit)
    return response.json(deliveries.serialize())
  }

  async show({ params, response }: HttpContext) {
    const delivery = await WebhookDelivery.query()
      .where('id', params.id)
      .preload('endpoint')
      .preload('attemptHistory', (q) => q.orderBy('attemptNumber', 'asc'))
      .firstOrFail()
    return response.json(delivery.serialize())
  }

  async retry({ params, response }: HttpContext) {
    const delivery = await WebhookDelivery.findOrFail(params.id)

    if (delivery.status === 'delivered') {
      return response.status(422).json({ error: 'Cannot retry a delivered delivery' })
    }

    await delivery.merge({ status: 'pending', nextAttemptAt: null }).save()

    const queue = createDeliveryQueue()
    await queue.add(
      'deliver',
      { deliveryId: delivery.id, endpointId: delivery.endpointId },
      { jobId: `retry-${delivery.id}-${Date.now()}` }
    )
    await queue.close()

    return response.json({ message: 'Requeued', id: delivery.id })
  }
}

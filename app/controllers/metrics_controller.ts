import type { HttpContext } from '@adonisjs/core/http'
import db from '@adonisjs/lucid/services/db'
import { createDeliveryQueue } from '#services/queue_service'

export default class MetricsController {
  async index({ response }: HttpContext) {
    const [counts] = await db.rawQuery(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'pending') AS pending_count,
        COUNT(*) FILTER (WHERE status = 'delivering') AS delivering_count,
        COUNT(*) FILTER (WHERE status = 'delivered') AS delivered_count,
        COUNT(*) FILTER (WHERE status = 'failed') AS failed_count,
        COUNT(*) FILTER (WHERE status = 'abandoned') AS abandoned_count
      FROM webhook_deliveries
    `)

    const queue = createDeliveryQueue()
    const [waiting, active] = await Promise.all([queue.getWaitingCount(), queue.getActiveCount()])
    await queue.close()

    return response.json({
      queue_depth: waiting + active,
      delivered_count: Number(counts.delivered_count),
      abandoned_count: Number(counts.abandoned_count),
      pending_count: Number(counts.pending_count),
      failed_count: Number(counts.failed_count),
      queue_stats: { waiting, active },
    })
  }
}

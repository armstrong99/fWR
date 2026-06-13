import { Queue, Worker, QueueEvents } from 'bullmq'
import env from '#start/env'

export const DELIVERY_QUEUE = 'webhook-delivery'

const redisConnection = {
  host: env.get('REDIS_HOST'),
  port: env.get('REDIS_PORT'),
}

export function createDeliveryQueue() {
  return new Queue(DELIVERY_QUEUE, {
    connection: redisConnection,
    defaultJobOptions: {
      attempts: 5,
      backoff: {
        type: 'custom',
      },
      removeOnComplete: 100,
      removeOnFail: 500,
    },
  })
}

export function createQueueEvents() {
  return new QueueEvents(DELIVERY_QUEUE, { connection: redisConnection })
}

export { redisConnection }

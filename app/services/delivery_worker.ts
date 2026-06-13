import { Worker, type Job } from 'bullmq'
import { Pool } from 'pg'
import { redisConnection, DELIVERY_QUEUE } from '#services/queue_service'
import { processDelivery } from '#services/process_delivery'
import env from '#start/env'

export interface DeliveryJobData {
  deliveryId: string
  endpointId: string
}

function createPool() {
  return new Pool({
    host: env.get('DB_HOST'),
    port: env.get('DB_PORT'),
    user: env.get('DB_USER'),
    password: env.get('DB_PASSWORD'),
    database: env.get('DB_DATABASE'),
  })
}

async function handleJob(job: Job<DeliveryJobData>): Promise<void> {
  const pool = createPool()
  try {
    await processDelivery(job.data.deliveryId, pool)
  } finally {
    await pool.end()
  }
}

export class DeliveryWorker {
  private worker: Worker<DeliveryJobData> | null = null

  start() {
    this.worker = new Worker<DeliveryJobData>(
      DELIVERY_QUEUE,
      handleJob,
      {
        connection: redisConnection,
        concurrency: 10,
        limiter: {
          max: 20,
          duration: 60_000,
        },
      }
    )

    this.worker.on('failed', (job, err) => {
      console.error(`Job ${job?.id} failed:`, err.message)
    })

    this.worker.on('completed', (job) => {
      console.log(`Job ${job.id} completed`)
    })

    console.log('Delivery worker started')
  }

  async stop() {
    if (this.worker) {
      await this.worker.close()
      this.worker = null
    }
  }
}

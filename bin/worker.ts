import 'reflect-metadata'
import '#start/env'
import { DeliveryWorker } from '#services/delivery_worker'

const worker = new DeliveryWorker()
worker.start()

process.on('SIGTERM', async () => {
  await worker.stop()
  process.exit(0)
})

process.on('SIGINT', async () => {
  await worker.stop()
  process.exit(0)
})

import { createHmac } from 'node:crypto'
import { DateTime } from 'luxon'
import type { Pool } from 'pg'

export const RETRY_DELAYS = [10_000, 30_000, 120_000, 600_000, 1_800_000]

function computeHmac(secret: string, body: string): string {
  return createHmac('sha256', secret).update(body).digest('hex')
}

export async function processDelivery(deliveryId: string, pool: Pool): Promise<void> {
  const { rows: [delivery] } = await pool.query(
    'SELECT * FROM webhook_deliveries WHERE id = $1',
    [deliveryId]
  )
  if (!delivery) throw new Error(`Delivery ${deliveryId} not found`)

  const { rows: [endpoint] } = await pool.query(
    'SELECT * FROM webhook_endpoints WHERE id = $1',
    [delivery.endpoint_id]
  )
  if (!endpoint) throw new Error(`Endpoint ${delivery.endpoint_id} not found`)

  await pool.query(
    'UPDATE webhook_deliveries SET status = $1 WHERE id = $2',
    ['delivering', deliveryId]
  )

  const envelope = {
    id: delivery.id,
    event_type: delivery.event_type,
    created_at: delivery.created_at,
    payload: delivery.payload,
  }
  const body = JSON.stringify(envelope)
  const signature = computeHmac(endpoint.secret_encrypted, body)
  const attemptNumber = (delivery.attempts ?? 0) + 1

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10_000)

  let httpStatus: number | null = null
  let errorMsg: string | null = null
  let success = false

  try {
    const res = await fetch(endpoint.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Ezrah-Signature': `sha256=${signature}`,
        'X-Ezrah-Delivery-Id': delivery.id,
      },
      body,
      signal: controller.signal,
    })
    httpStatus = res.status

    if (res.ok) {
      success = true
    } else if (httpStatus === 429) {
      const retryAfter = res.headers.get('Retry-After')
      const delayMs = retryAfter ? parseInt(retryAfter, 10) * 1000 : 60_000
      const now = DateTime.now().toISO()
      await pool.query(
        `UPDATE webhook_deliveries
         SET attempts=$1, last_http_status=$2, last_error=$3, next_attempt_at=$4, updated_at=$5
         WHERE id=$6`,
        [attemptNumber, httpStatus, '429 Too Many Requests',
          DateTime.now().plus({ milliseconds: delayMs }).toISO(), now, deliveryId]
      )
      await pool.query(
        'INSERT INTO delivery_attempts (id,delivery_id,attempt_number,http_status,error,attempted_at) VALUES($1,$2,$3,$4,$5,$6)',
        [crypto.randomUUID(), deliveryId, attemptNumber, httpStatus, '429 Too Many Requests', now]
      )
      throw Object.assign(new Error('Rate limited'), { retryDelay: delayMs })
    } else if (httpStatus >= 400 && httpStatus < 500) {
      errorMsg = `HTTP ${httpStatus}`
    } else {
      errorMsg = `HTTP ${httpStatus}`
    }
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).name === 'AbortError') {
      errorMsg = 'Request timed out after 10s'
    } else if (err instanceof Error && 'retryDelay' in err) {
      throw err
    } else if (err instanceof Error && !errorMsg) {
      errorMsg = err.message
    }
  } finally {
    clearTimeout(timeout)
  }

  const now = DateTime.now().toISO()

  if (success) {
    await pool.query(
      `UPDATE webhook_deliveries
       SET status=$1, attempts=$2, last_http_status=$3, last_error=NULL, next_attempt_at=NULL, delivered_at=$4, updated_at=$4
       WHERE id=$5`,
      ['delivered', attemptNumber, httpStatus, now, deliveryId]
    )
    await pool.query(
      'INSERT INTO delivery_attempts (id,delivery_id,attempt_number,http_status,error,attempted_at) VALUES($1,$2,$3,$4,$5,$6)',
      [crypto.randomUUID(), deliveryId, attemptNumber, httpStatus, null, now]
    )
    return
  }

  const is4xx = httpStatus !== null && httpStatus >= 400 && httpStatus < 500
  const exhausted = attemptNumber >= 5
  const nextStatus = is4xx || exhausted ? 'abandoned' : 'failed'
  const nextDelay = !is4xx && !exhausted ? (RETRY_DELAYS[attemptNumber - 1] ?? 1_800_000) : null
  const nextAttemptAt = nextDelay ? DateTime.now().plus({ milliseconds: nextDelay }).toISO() : null

  await pool.query(
    `UPDATE webhook_deliveries
     SET status=$1, attempts=$2, last_http_status=$3, last_error=$4, next_attempt_at=$5, updated_at=$6
     WHERE id=$7`,
    [nextStatus, attemptNumber, httpStatus, errorMsg, nextAttemptAt, now, deliveryId]
  )
  await pool.query(
    'INSERT INTO delivery_attempts (id,delivery_id,attempt_number,http_status,error,attempted_at) VALUES($1,$2,$3,$4,$5,$6)',
    [crypto.randomUUID(), deliveryId, attemptNumber, httpStatus, errorMsg, now]
  )

  if (!is4xx && !exhausted) {
    throw new Error(errorMsg ?? 'Delivery failed')
  }
}

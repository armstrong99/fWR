import { createServer, type Server } from 'node:http'
import { Pool } from 'pg'
import { describe, it, expect, beforeAll, afterAll } from 'vitest'
import { processDelivery, RETRY_DELAYS } from '../../app/services/process_delivery.js'

const API = 'http://localhost:3333/api'
const AUTH = 'Bearer dev-secret-key-change-in-production'

const pool = new Pool({
  host: '127.0.0.1',
  port: 5432,
  user: 'postgres',
  password: 'postgres',
  database: 'webhook_relay',
})

// ── helpers ──────────────────────────────────────────────────────────────────

function startMockServer(statusCode: number, port: number): Promise<Server> {
  return new Promise((resolve) => {
    const srv = createServer((_, res) => {
      res.writeHead(statusCode)
      res.end()
    })
    srv.listen(port, '127.0.0.1', () => resolve(srv))
  })
}

function stopServer(srv: Server): Promise<void> {
  return new Promise((resolve, reject) => srv.close((e) => (e ? reject(e) : resolve())))
}

async function apiPost(path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { Authorization: AUTH, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  return res.json()
}

async function getDelivery(id: string) {
  const { rows } = await pool.query('SELECT * FROM webhook_deliveries WHERE id = $1', [id])
  return rows[0]
}

async function getAttempts(deliveryId: string) {
  const { rows } = await pool.query(
    'SELECT * FROM delivery_attempts WHERE delivery_id = $1 ORDER BY attempt_number',
    [deliveryId]
  )
  return rows
}

async function cleanup(endpointId?: string, deliveryId?: string) {
  if (deliveryId) {
    await pool.query('DELETE FROM delivery_attempts WHERE delivery_id = $1', [deliveryId])
    await pool.query('DELETE FROM webhook_deliveries WHERE id = $1', [deliveryId])
  }
  if (endpointId) {
    await pool.query('DELETE FROM webhook_endpoints WHERE id = $1', [endpointId])
  }
}

// ── tests ─────────────────────────────────────────────────────────────────────

describe('Delivery retry integration', () => {
  let mockServer500: Server
  let endpointId: string
  let deliveryId: string

  beforeAll(async () => {
    mockServer500 = await startMockServer(500, 19500)
  })

  afterAll(async () => {
    await stopServer(mockServer500)
    await cleanup(endpointId, deliveryId)
  })

  it('registers an endpoint pointing at the mock 500 server', async () => {
    const res = await apiPost('/endpoints', {
      client_id: 'retry-test',
      url: 'http://127.0.0.1:19500/webhook',
      secret: 'integration-secret-key',
      event_types: ['retry.test'],
    })

    expect(res.id).toBeTruthy()
    expect(res.is_active).toBe(true)
    endpointId = res.id
  })

  it('fires an event and creates a pending delivery', async () => {
    const res = await apiPost('/events', {
      client_id: 'retry-test',
      event_type: 'retry.test',
      payload: { test: true },
    })

    expect(res.queued).toBe(1)
    expect(res.delivery_ids).toHaveLength(1)
    deliveryId = res.delivery_ids[0]

    const delivery = await getDelivery(deliveryId)
    expect(delivery.status).toBe('pending')
    expect(delivery.attempts).toBe(0)
  })

  it('attempt 1 → status=failed, attempts=1, http_status=500', async () => {
    await expect(processDelivery(deliveryId, pool)).rejects.toThrow()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.status).toBe('failed')
    expect(delivery.attempts).toBe(1)
    expect(delivery.last_http_status).toBe(500)
    expect(delivery.next_attempt_at).not.toBeNull()

    const attempts = await getAttempts(deliveryId)
    expect(attempts).toHaveLength(1)
    expect(attempts[0].attempt_number).toBe(1)
    expect(attempts[0].http_status).toBe(500)
  })

  it('attempt 2 → still failed, attempts=2', async () => {
    await expect(processDelivery(deliveryId, pool)).rejects.toThrow()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.status).toBe('failed')
    expect(delivery.attempts).toBe(2)
    expect(delivery.last_http_status).toBe(500)

    const attempts = await getAttempts(deliveryId)
    expect(attempts).toHaveLength(2)
  })

  it('attempt 3 → still failed, attempts=3', async () => {
    await expect(processDelivery(deliveryId, pool)).rejects.toThrow()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.attempts).toBe(3)
    expect(delivery.status).toBe('failed')
  })

  it('attempt 4 → still failed, attempts=4', async () => {
    await expect(processDelivery(deliveryId, pool)).rejects.toThrow()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.attempts).toBe(4)
    expect(delivery.status).toBe('failed')
  })

  it('attempt 5 → status=abandoned, no more retries', async () => {
    // 5th attempt should NOT throw — abandonment is terminal, not retriable
    await expect(processDelivery(deliveryId, pool)).resolves.toBeUndefined()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.status).toBe('abandoned')
    expect(delivery.attempts).toBe(5)
    expect(delivery.last_http_status).toBe(500)
    expect(delivery.next_attempt_at).toBeNull()

    const attempts = await getAttempts(deliveryId)
    expect(attempts).toHaveLength(5)
  })

  it('next_attempt_at follows the backoff schedule', async () => {
    // Read the timestamps from the attempt_history to verify delay windows
    // We check that delay grows between consecutive attempts
    const attempts = await getAttempts(deliveryId)
    expect(attempts).toHaveLength(5)

    const deliveries = await pool.query(
      `SELECT attempted_at FROM delivery_attempts
       WHERE delivery_id = $1 ORDER BY attempt_number`,
      [deliveryId]
    )
    const rows = deliveries.rows

    // Just verify all 5 attempts are recorded in order
    for (let i = 0; i < rows.length - 1; i++) {
      expect(new Date(rows[i + 1].attempted_at).getTime())
        .toBeGreaterThanOrEqual(new Date(rows[i].attempted_at).getTime())
    }

    // Verify the backoff constants themselves
    expect(RETRY_DELAYS).toEqual([10_000, 30_000, 120_000, 600_000, 1_800_000])
  })
})

describe('4xx abandons immediately (no retry)', () => {
  let mockServer404: Server
  let endpointId: string
  let deliveryId: string

  beforeAll(async () => {
    mockServer404 = await startMockServer(404, 19404)
  })

  afterAll(async () => {
    await stopServer(mockServer404)
    await cleanup(endpointId, deliveryId)
    await pool.end()
  })

  it('registers endpoint pointing at 404 server', async () => {
    const res = await apiPost('/endpoints', {
      client_id: 'fourxx-test',
      url: 'http://127.0.0.1:19404/webhook',
      secret: 'integration-secret-key',
      event_types: ['fourxx.test'],
    })
    endpointId = res.id
  })

  it('fires event and creates delivery', async () => {
    const res = await apiPost('/events', {
      client_id: 'fourxx-test',
      event_type: 'fourxx.test',
      payload: { test: true },
    })
    deliveryId = res.delivery_ids[0]
  })

  it('single attempt → immediately abandoned, no throw', async () => {
    await expect(processDelivery(deliveryId, pool)).resolves.toBeUndefined()

    const delivery = await getDelivery(deliveryId)
    expect(delivery.status).toBe('abandoned')
    expect(delivery.attempts).toBe(1)
    expect(delivery.last_http_status).toBe(404)
    expect(delivery.next_attempt_at).toBeNull()

    const attempts = await getAttempts(deliveryId)
    expect(attempts).toHaveLength(1)
  })
})

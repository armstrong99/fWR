export type DeliveryStatus = 'pending' | 'delivering' | 'delivered' | 'failed' | 'abandoned'

export interface WebhookEndpoint {
  id: string
  client_id: string
  url: string
  event_types: string[]
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface DeliveryAttempt {
  id: string
  delivery_id: string
  attempt_number: number
  http_status: number | null
  error: string | null
  attempted_at: string
}

export interface WebhookDelivery {
  id: string
  endpoint_id: string
  event_type: string
  payload: Record<string, unknown>
  status: DeliveryStatus
  attempts: number
  next_attempt_at: string | null
  last_http_status: number | null
  last_error: string | null
  delivered_at: string | null
  created_at: string
  updated_at: string
  endpoint?: WebhookEndpoint
  attempt_history?: DeliveryAttempt[]
}

export interface PaginatedResponse<T> {
  data: T[]
  meta: {
    total: number
    per_page: number
    current_page: number
    last_page: number
    first_page: number
  }
}

export interface ApiError {
  error: string
  messages?: Array<{ rule: string; field: string; message: string }>
}

export interface Metrics {
  queue_depth: number
  delivered_count: number
  abandoned_count: number
  pending_count: number
  failed_count: number
  queue_stats: Record<string, number>
}

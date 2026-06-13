import { apiClient } from './client'

export const eventsApi = {
  fire(data: { client_id: string; event_type: string; payload: Record<string, unknown> }) {
    return apiClient.post<{ message: string; queued: number; delivery_ids: string[] }>(
      '/events',
      data
    )
  },
}

import { apiClient } from './client'
import type { PaginatedResponse, WebhookDelivery } from '@/types'

export const deliveriesApi = {
  list(params: { endpoint_id?: string; status?: string; page?: number; limit?: number } = {}) {
    return apiClient.get<PaginatedResponse<WebhookDelivery>>('/deliveries', { params })
  },

  get(id: string) {
    return apiClient.get<WebhookDelivery>(`/deliveries/${id}`)
  },

  retry(id: string) {
    return apiClient.post<{ message: string; id: string }>(`/deliveries/${id}/retry`)
  },
}

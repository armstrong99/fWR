import { apiClient } from './client'
import type { WebhookEndpoint } from '@/types'

export const endpointsApi = {
  list(clientId: string) {
    return apiClient.get<WebhookEndpoint[]>('/endpoints', { params: { client_id: clientId } })
  },

  create(data: { client_id: string; url: string; secret: string; event_types: string[] }) {
    return apiClient.post<WebhookEndpoint>('/endpoints', data)
  },

  deactivate(id: string) {
    return apiClient.delete<{ message: string; id: string }>(`/endpoints/${id}`)
  },
}

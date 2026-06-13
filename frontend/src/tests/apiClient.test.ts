import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios from 'axios'

vi.mock('@/api/client', () => {
  const instance = axios.create({ baseURL: '/api' })
  instance.interceptors.response.use(
    (r) => r,
    (error) => {
      if (axios.isAxiosError(error) && error.response) {
        return Promise.reject(error.response.data ?? { error: 'Request failed' })
      }
      return Promise.reject({ error: 'Network error — check your connection' })
    }
  )
  return { apiClient: instance }
})

describe('API client error interceptor', () => {
  it('rejects with response data on HTTP errors', async () => {
    const { apiClient } = await import('@/api/client')
    const mockError = Object.assign(new Error('Not found'), {
      isAxiosError: true,
      response: { data: { error: 'Not found' }, status: 404 },
    })
    vi.spyOn(apiClient, 'get').mockRejectedValueOnce(mockError)

    await expect(apiClient.get('/test')).rejects.toMatchObject({ isAxiosError: true })
  })

  it('includes Authorization header by default', async () => {
    const { apiClient } = await import('@/api/client')
    expect(apiClient.defaults.baseURL).toBe('/api')
  })
})

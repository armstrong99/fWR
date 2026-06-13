import axios from 'axios'
import type { AxiosInstance } from 'axios'

const API_KEY = import.meta.env.VITE_API_KEY ?? 'dev-secret-key-change-in-production'

export const apiClient: AxiosInstance = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${API_KEY}`,
  },
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response) {
      return Promise.reject(error.response.data ?? { error: 'Request failed' })
    }
    return Promise.reject({ error: 'Network error — check your connection' })
  }
)

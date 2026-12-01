import axios from 'axios'
import type { User } from './services/authService'

export const API_BASE_URL = import.meta.env.VITE_API_URL

let accessToken: string | null = null

export const tokenStore = {
  get: () => accessToken,
  set: (token: string | null) => {
    accessToken = token
  },
  clear: () => {
    accessToken = null
  },
}

const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
})

async function refreshAccessToken() {
  const { data } = await api.post<{
    accessToken: string
    user: User
  }>('/auth/refresh-token')
  return data
}

export const AUTH_EXPIRED_EVENT = 'auth:expired'

let refreshPromise: Promise<{ accessToken: string; user: User }> | null = null

export function getRefreshedSession(): Promise<{
  accessToken: string
  user: User
}> {
  if (!refreshPromise) {
    refreshPromise = refreshAccessToken()
      .then((data) => {
        tokenStore.set(data.accessToken)
        return data
      })
      .catch((error) => {
        // Only an explicit rejection from the refresh endpoint (401/403) means the session
        // is gone. Transient failures (network blip, 5xx) must NOT force-logout the user —
        // rethrow and let the caller surface a normal error instead.
        const status = axios.isAxiosError(error)
          ? error.response?.status
          : undefined
        if (status === 401 || status === 403) {
          tokenStore.clear()
          window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT))
        }
        throw error
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config
    const status = error.response?.status

    if (status !== 401 || !original || original._retry) {
      return Promise.reject(error)
    }

    const url = original.url ?? ''
    if (url.includes('/auth/refresh-token') || url.includes('/auth/login')) {
      return Promise.reject(error)
    }

    original._retry = true

    try {
      const { accessToken: newToken } = await getRefreshedSession()
      original.headers.Authorization = `Bearer ${newToken}`
      return api(original)
    } catch (refreshError) {
      return Promise.reject(refreshError)
    }
  },
)

export default api

import { AUTH_EXPIRED_EVENT } from '@/axios'
import {
  authService,
  type AuthSuccessResponse,
  type LoginPayload,
  type LoginResponse,
  type User,
} from '@/services/authService'
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (payload: LoginPayload) => Promise<LoginResponse>
  completeAuth: (response: AuthSuccessResponse) => void
  updateProfile: (payload: {
    name?: string
    avatar?: string | null
  }) => Promise<void>
  logout: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isAuthenticated, setIsAuthenticated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)

  const clearSession = useCallback(() => {
    setUser(null)
    setIsAuthenticated(false)
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      const sessionUser = await authService.bootstrapSession()
      if (!active) return
      if (sessionUser) {
        setUser(sessionUser)
        setIsAuthenticated(true)
      } else {
        clearSession()
      }
      setIsLoading(false)
    })()
    return () => {
      active = false
    }
  }, [clearSession])

  useEffect(() => {
    const onExpired = () => clearSession()
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired)
  }, [clearSession])

  const completeAuth = useCallback((response: AuthSuccessResponse) => {
    setUser(response.user)
    setIsAuthenticated(true)
  }, [])

  const login = useCallback(
    async (payload: LoginPayload) => {
      const result = await authService.login(payload)
      if (result.status === 'success') completeAuth(result)
      return result
    },
    [completeAuth],
  )

  const updateProfile = useCallback(
    async (payload: { name?: string; avatar?: string | null }) => {
      const updated = await authService.updateProfile(payload)
      setUser(updated)
    },
    [],
  )

  const logout = useCallback(async () => {
    try {
      await authService.logout()
    } finally {
      clearSession()
    }
  }, [clearSession])

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        login,
        completeAuth,
        updateProfile,
        logout,
      }}>
      {children}
    </AuthContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

// eslint-disable-next-line react-refresh/only-export-components
export function useIsAdmin() {
  const { user } = useAuth()
  return user?.roleName === 'admin'
}

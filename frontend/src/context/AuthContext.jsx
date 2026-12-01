// Owner: Kamakshi (US-09).
// Knows who is logged in. Loads getMe() once on start and offers login, register and logout.
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import * as api from '../api/client.js'

// Outside an AuthProvider (e.g. a component test) everyone is a visitor.
const visitor = {
  user: null,
  loading: false,
  login: async () => {
    throw new Error('AuthProvider is missing')
  },
  register: async () => {
    throw new Error('AuthProvider is missing')
  },
  logout: async () => {},
}

const AuthContext = createContext(visitor)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let ignore = false
    api
      .getMe()
      .then((me) => {
        if (!ignore) setUser(me)
      })
      .catch(() => {
        // Server unreachable: carry on as a visitor.
        if (!ignore) setUser(null)
      })
      .finally(() => {
        if (!ignore) setLoading(false)
      })
    return () => {
      ignore = true
    }
  }, [])

  const login = useCallback(async (email, password) => {
    const data = await api.login(email, password)
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (email, password) => {
    const data = await api.register(email, password)
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.logout()
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  return useContext(AuthContext)
}

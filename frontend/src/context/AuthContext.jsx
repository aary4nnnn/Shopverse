import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { AUTH_STORAGE_KEY } from '../services/apiClient'
import {
  changePassword as changePasswordRequest,
  fetchCurrentUser,
  fetchRecoveryQuestion,
  fetchSecurityQuestions,
  loginUser,
  logoutUser,
  recoverUserPassword,
  registerUser,
  updateProfile as updateProfileRequest,
} from '../services/authApi'
import { useLocalStorage } from '../hooks/useLocalStorage'

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext(null)

/**
 * Holds the current user/role/token and exposes login/logout/register/
 * recovery actions calling the `/api/auth` endpoints (contracts/api.md).
 * Hydrates `isLoading` → false once the stored token (if any) has been
 * validated against `GET /auth/me`.
 */
export function AuthProvider({ children }) {
  const [auth, setAuth] = useLocalStorage(AUTH_STORAGE_KEY, null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function hydrate() {
      if (!auth?.token) {
        setIsLoading(false)
        return
      }

      try {
        const user = await fetchCurrentUser()
        if (!cancelled) setAuth((prev) => (prev ? { ...prev, user } : prev))
      } catch {
        if (!cancelled) setAuth(null)
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    hydrate()
    return () => {
      cancelled = true
    }
    // Only re-run when the stored token itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.token])

  const login = useCallback(
    async (email, password) => {
      const data = await loginUser({ email, password })
      setAuth({ token: data.token, user: data.user })
      return data.user
    },
    [setAuth],
  )

  const register = useCallback(async (payload) => {
    return registerUser(payload)
  }, [])

  const logout = useCallback(async () => {
    try {
      await logoutUser()
    } finally {
      setAuth(null)
    }
  }, [setAuth])

  const getSecurityQuestions = useCallback(async () => {
    return fetchSecurityQuestions()
  }, [])

  const getSecurityQuestion = useCallback(async (email) => {
    const data = await fetchRecoveryQuestion(email)
    return data.securityQuestion
  }, [])

  const recoverPassword = useCallback(async (email, securityAnswer, newPassword) => {
    const data = await recoverUserPassword({
      email,
      securityAnswer,
      newPassword,
    })
    return data
  }, [])

  const updateProfile = useCallback(
    async (payload) => {
      const user = await updateProfileRequest(payload)
      setAuth((prev) => (prev ? { ...prev, user } : prev))
      return user
    },
    [setAuth],
  )

  const changePassword = useCallback(async (currentPassword, newPassword) => {
    return changePasswordRequest({ currentPassword, newPassword })
  }, [])

  const value = useMemo(
    () => ({
      user: auth?.user ?? null,
      token: auth?.token ?? null,
      isLoading,
      login,
      register,
      logout,
      getSecurityQuestions,
      getSecurityQuestion,
      recoverPassword,
      updateProfile,
      changePassword,
    }),
    [
      auth,
      isLoading,
      login,
      register,
      logout,
      getSecurityQuestions,
      getSecurityQuestion,
      recoverPassword,
      updateProfile,
      changePassword,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

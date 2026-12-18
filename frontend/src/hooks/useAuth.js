import { useContext } from 'react'
import { AuthContext } from '../context/AuthContext'

/**
 * Reads `{ user, token, isLoading, login, register, logout, ... }` from
 * `AuthContext`. Must be used within an `<AuthProvider>`.
 */
export function useAuth() {
  const context = useContext(AuthContext)

  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }

  return context
}

import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { ROLE_LANDING_PATH } from '../../utilities/roles'

/**
 * Guards routes meant only for unauthenticated visitors (login, register,
 * recovery). Already-authenticated users are redirected to the landing
 * area matching their role instead of seeing the auth forms again.
 */
export function PublicRoute() {
  const { user, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text">
        Loading…
      </div>
    )
  }

  if (user) {
    return <Navigate to={ROLE_LANDING_PATH[user.role] ?? '/'} replace />
  }

  return <Outlet />
}

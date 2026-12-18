import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'

/**
 * Guards a route tree: while auth state is hydrating it renders a neutral
 * loading state; unauthenticated users are redirected to `/login`; if
 * `allowedRoles` is given and the user's role isn't included, they're sent
 * to `/not-permitted`. Otherwise renders the matched child route.
 *
 * This is a UX convenience only — every API call is independently
 * authorized server-side (FR-012); this component does not replace that.
 */
export function ProtectedRoute({ allowedRoles }) {
  const { user, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg text-text">
        Loading…
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/not-permitted" replace />
  }

  return <Outlet />
}

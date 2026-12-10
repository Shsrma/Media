import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import type { Role } from '@/types/auth'

interface ProtectedRouteProps {
  roles?: Role[]
}

/**
 * Route-level guard for UX convenience only — NOT the real authorization
 * boundary. The real boundary is Firestore/Storage security rules, which
 * trust only the Auth custom claim and are enforced no matter what this
 * component does. See docs/SECURITY_PLAN.md.
 */
export function ProtectedRoute({ roles }: ProtectedRouteProps) {
  const { user, role, initializing } = useAuth()
  const location = useLocation()

  if (initializing) {
    return <div className="flex min-h-svh items-center justify-center text-muted-foreground">Loading…</div>
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (roles && roles.length > 0 && (!role || !roles.includes(role))) {
    return <Navigate to="/403" replace />
  }

  return <Outlet />
}

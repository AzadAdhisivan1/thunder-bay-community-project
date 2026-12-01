// Owner: Kamakshi (US-09).
// Wraps pages that need an account. Visitors go to /login and come back here afterwards.
// With role="admin", logged-in users who aren't admins see a short message instead.
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function RequireAuth({ role, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) return <p className="status">Loading...</p>
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />
  if (role && user.role !== role) {
    return (
      <p className="status status-error" role="alert">
        Admins only.
      </p>
    )
  }
  return children
}

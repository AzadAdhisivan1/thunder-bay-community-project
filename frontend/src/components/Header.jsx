// Owner: Kamakshi (US-09).
// Visitors see "Log in" and "Sign up". Logged-in users see their email, their pages and
// "Log out"; admins also get an "Admin" link.
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function Header() {
  const { user, loading, logout } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/')
  }

  return (
    <header className="app-header">
      <Link to="/" className="brand">
        Thunder Link
      </Link>
      {!loading && (
        <nav className="header-nav" aria-label="Account">
          {user ? (
            <>
              <span className="header-email" title={user.email}>
                {user.email}
              </span>
              <Link to="/favourites">Favourites</Link>
              <Link to="/preferences">Preferences</Link>
              {user.role === 'admin' && <Link to="/admin">Admin</Link>}
              <button type="button" className="link-button" onClick={handleLogout}>
                Log out
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Log in</Link>
              <Link to="/signup">Sign up</Link>
            </>
          )}
        </nav>
      )}
    </header>
  )
}

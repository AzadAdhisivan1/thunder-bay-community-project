// Owner: Kamakshi (US-09). Log in, then go back to the page that asked for it.
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'

// Where RequireAuth sent us from, e.g. /favourites. Defaults to the home page.
export function returnPath(location) {
  const from = location.state?.from
  return from ? `${from.pathname}${from.search || ''}` : '/'
}

export default function LoginPage() {
  const { user, login } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const next = returnPath(location)

  if (user) return <Navigate to={next} replace />

  return (
    <section className="auth-page">
      <h1>Log in</h1>
      <AuthForm
        submitLabel="Log in"
        autoCompletePassword="current-password"
        onSubmit={async (email, password) => {
          await login(email, password)
          navigate(next, { replace: true })
        }}
      />
      <p>
        New here?{' '}
        <Link to="/signup" state={location.state}>
          Create an account
        </Link>
      </p>
    </section>
  )
}

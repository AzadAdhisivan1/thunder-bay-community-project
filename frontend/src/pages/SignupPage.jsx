// Owner: Kamakshi (US-09). Create an account; signing up also logs you in.
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import AuthForm from '../components/AuthForm.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { returnPath } from './LoginPage.jsx'

export default function SignupPage() {
  const { user, register } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const next = returnPath(location)

  if (user) return <Navigate to={next} replace />

  return (
    <section className="auth-page">
      <h1>Sign up</h1>
      <AuthForm
        submitLabel="Create account"
        passwordHint="At least 8 characters."
        autoCompletePassword="new-password"
        onSubmit={async (email, password) => {
          await register(email, password)
          navigate(next, { replace: true })
        }}
      />
      <p>
        Already have an account?{' '}
        <Link to="/login" state={location.state}>
          Log in
        </Link>
      </p>
    </section>
  )
}

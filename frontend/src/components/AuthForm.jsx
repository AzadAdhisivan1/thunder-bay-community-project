// Owner: Kamakshi (US-09).
// Email + password form shared by the Log in and Sign up pages.
// Shows the server's own error message (e.g. "Incorrect email or password").
import { useState } from 'react'

export default function AuthForm({ submitLabel, passwordHint, onSubmit, autoCompletePassword }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password')
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSubmit(email.trim(), password)
    } catch (err) {
      setError(err?.message || 'Something went wrong. Please try again.')
      setBusy(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit} noValidate>
      <label htmlFor="auth-email">Email</label>
      <input
        id="auth-email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
      />
      <label htmlFor="auth-password">Password</label>
      <input
        id="auth-password"
        type="password"
        autoComplete={autoCompletePassword}
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        aria-describedby={passwordHint ? 'auth-password-hint' : undefined}
      />
      {passwordHint && (
        <p id="auth-password-hint" className="hint">
          {passwordHint}
        </p>
      )}
      {error && (
        <p className="status status-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" disabled={busy}>
        {busy ? 'Please wait...' : submitLabel}
      </button>
    </form>
  )
}

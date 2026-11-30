// Owner: Kamakshi (US-11).
// "Save" / "Saved" toggle for one service. Visitors get a "Log in to save" link instead.
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { getFavourites, removeFavourite, saveFavourite } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'

export default function FavouriteButton({ serviceId }) {
  const { user } = useAuth()
  const location = useLocation()
  const [saved, setSaved] = useState(false)
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user) return undefined
    let ignore = false
    setStatus('loading')
    getFavourites()
      .then((favourites) => {
        if (ignore) return
        setSaved(favourites.some((service) => String(service.id) === String(serviceId)))
        setStatus('ready')
      })
      .catch(() => {
        // Still let the user try to save; the button starts as "Save".
        if (!ignore) setStatus('ready')
      })
    return () => {
      ignore = true
    }
  }, [user, serviceId])

  if (!user) {
    return (
      <Link className="favourite-login" to="/login" state={{ from: location }}>
        Log in to save
      </Link>
    )
  }

  async function toggle() {
    setStatus('saving')
    setError('')
    try {
      if (saved) await removeFavourite(serviceId)
      else await saveFavourite(serviceId)
      setSaved(!saved)
    } catch {
      setError(saved ? 'Could not remove it. Please try again.' : 'Could not save it. Please try again.')
    }
    setStatus('ready')
  }

  return (
    <div className="favourite">
      <button
        type="button"
        className={saved ? 'button button-saved' : 'button'}
        aria-pressed={saved}
        disabled={status !== 'ready'}
        onClick={toggle}
      >
        {saved ? 'Saved' : 'Save'}
      </button>
      {error && (
        <p className="status status-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

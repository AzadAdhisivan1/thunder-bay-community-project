// Owner: Kamakshi (US-11). The logged-in user's saved services, each with a Remove button.
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getFavourites, removeFavourite } from '../api/client.js'
import ServiceCard from '../components/ServiceCard.jsx'

export default function FavouritesPage() {
  const [favourites, setFavourites] = useState([])
  const [status, setStatus] = useState('loading')
  const [error, setError] = useState('')

  useEffect(() => {
    let ignore = false
    getFavourites()
      .then((data) => {
        if (!ignore) {
          setFavourites(data)
          setStatus('done')
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [])

  async function handleRemove(service) {
    setError('')
    try {
      await removeFavourite(service.id)
      setFavourites((current) => current.filter((item) => item.id !== service.id))
    } catch {
      setError(`Could not remove ${service.name}. Please try again.`)
    }
  }

  return (
    <section className="favourites-page">
      <h1>My favourites</h1>
      {status === 'loading' && <p className="status">Loading your favourites...</p>}
      {status === 'error' && (
        <p className="status status-error" role="alert">
          Could not load your favourites. Please try again later.
        </p>
      )}
      {error && (
        <p className="status status-error" role="alert">
          {error}
        </p>
      )}
      {status === 'done' && favourites.length === 0 && (
        <p className="status">
          You haven&apos;t saved any services yet. <Link to="/#categories">Browse the categories</Link>{' '}
          and press Save on a service.
        </p>
      )}
      {status === 'done' && favourites.length > 0 && (
        <ul className="results-list" aria-label="Saved services">
          {favourites.map((service) => (
            <li key={service.id} className="favourite-item">
              <ServiceCard service={service} />
              <button type="button" className="link-button remove-button" onClick={() => handleRemove(service)}>
                Remove<span className="visually-hidden"> {service.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

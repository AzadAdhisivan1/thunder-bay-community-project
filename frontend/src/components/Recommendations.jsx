// Owner: Dhara (US-13). "Recommended for you" on the home page, for logged-in users only.
import { useEffect, useState } from 'react'
import { getRecommendations } from '../api/client.js'
import { useAuth } from '../context/AuthContext.jsx'
import { nearOf, useUserLocation } from '../context/LocationContext.jsx'
import ServiceCard from './ServiceCard.jsx'

export default function Recommendations() {
  const { user } = useAuth()
  const { location } = useUserLocation()
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('idle')

  useEffect(() => {
    if (!user) {
      setItems([])
      setStatus('idle')
      return undefined
    }
    let ignore = false
    setStatus('loading')
    // Recommendations are extra: if anything goes wrong, even before the request is sent,
    // the section just stays hidden and the rest of the home page works.
    let request
    try {
      request = Promise.resolve(getRecommendations(nearOf(location)))
    } catch (error) {
      request = Promise.reject(error)
    }
    request
      .then((data) => {
        if (!ignore) {
          setItems(data)
          setStatus('done')
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [user, location])

  if (!user || status === 'idle' || status === 'error') return null

  return (
    <section className="recommendations" aria-labelledby="recommendations-heading">
      <h2 id="recommendations-heading">Recommended for you</h2>
      {status === 'loading' && <p className="status">Loading recommendations...</p>}
      {status === 'done' && items.length === 0 && (
        <p className="status">No recommendations yet. Set your preferences or try a search.</p>
      )}
      {status === 'done' && items.length > 0 && (
        <ul className="results-list recommendations-list">
          {items.map(({ service, reason }) => (
            <li key={service.id}>
              <ServiceCard service={service} reason={reason} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

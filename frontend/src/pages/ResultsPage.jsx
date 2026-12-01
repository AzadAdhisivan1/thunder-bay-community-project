import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { getServicesByCategory, searchServices, smartSearch } from '../api/client.js'
import ResultsMap from '../components/ResultsMap.jsx'
import SearchBar from '../components/SearchBar.jsx'
import SortControl, { effectiveSort, hasDistances, sortServices } from '../components/SortControl.jsx'
import ServiceCard from '../components/ServiceCard.jsx'
import LocationControl from '../components/LocationControl.jsx'
import { nearOf, useUserLocation } from '../context/LocationContext.jsx'

// Owner: Kamakshi (list, US-02/03) + Dhara (map, US-05).
// Reads ?category=<slug> or ?q=<text> from the URL, loads results from api/client.js,
// shows them as ServiceCards and passes the same list to ResultsMap.
// ?sort=best|nearest|name picks the order (US-08).
// Typed searches use plain-language search (US-07) and say what was understood.

// The line under the search box, e.g. "Showing Food services for: student".
// null when the search found no category or user type to report.
export function describeSearch(search) {
  if (!search) return null
  if (search.fallback) return 'Showing keyword results'
  const category = search.understood?.category?.name
  const userType = search.understood?.user_type
  if (category && userType) return `Showing ${category} services for: ${userType}`
  if (category) return `Showing ${category} services`
  if (userType) return `Showing services for: ${userType}`
  return null
}

// Plain-language search; if that request fails, the plain keyword search still answers
// (NFR-04), and the page says it is showing keyword results.
// `near` (US-06) is only passed when the user set a location, so requests without one are unchanged.
async function loadSearch(query, near) {
  try {
    const data = near ? await smartSearch(query, near) : await smartSearch(query)
    return { services: data.results, search: { understood: data.understood, fallback: data.fallback } }
  } catch {
    const services = near ? await searchServices(query, near) : await searchServices(query)
    return { services, search: { fallback: true } }
  }
}

export default function ResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const query = (searchParams.get('q') || '').trim()
  const category = (searchParams.get('category') || '').trim()

  const [services, setServices] = useState([])
  const [status, setStatus] = useState('loading')
  const [search, setSearch] = useState(null)
  const { location } = useUserLocation()

  useEffect(() => {
    if (!query && !category) {
      setServices([])
      setStatus('idle')
      return undefined
    }

    let ignore = false
    setStatus('loading')
    setServices([])
    setSearch(null)
    const near = nearOf(location)
    const load = query
      ? loadSearch(query, near)
      : (near ? getServicesByCategory(category, near) : getServicesByCategory(category)).then((data) => ({
          services: data,
          search: null,
        }))
    load
      .then((data) => {
        if (!ignore) {
          setServices(data.services)
          setSearch(data.search)
          setStatus('done')
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [query, category, location])

  const sort = effectiveSort(searchParams.get('sort'), services)
  const sorted = sortServices(services, sort)

  function changeSort(value) {
    const next = new URLSearchParams(searchParams)
    if (value === 'best') next.delete('sort')
    else next.set('sort', value)
    setSearchParams(next, { replace: true })
  }

  // The category name comes from the results; fall back to the slug before they load.
  const categoryName = services[0]?.category?.name || category
  let heading = 'Results'
  if (query) heading = `Results for "${query}"`
  else if (category) heading = `Category: ${categoryName}`
  const understood = status === 'done' ? describeSearch(search) : null

  return (
    <section className="results-page">
      <h1>{heading}</h1>
      <SearchBar key={query} initialQuery={query} />
      <LocationControl />
      {understood && (
        <p className="search-understood" role="status">
          {understood}
        </p>
      )}

      {status === 'idle' && (
        <p className="status">
          Type a search above or <Link to="/#categories">browse the categories</Link>.
        </p>
      )}
      {status === 'loading' && <p className="status">Loading results...</p>}
      {status === 'error' && (
        <p className="status status-error" role="alert">
          Could not load results. Please try again later.
        </p>
      )}
      {status === 'done' && services.length === 0 && (
        <p className="status">
          No results found. <Link to="/#categories">Browse the categories</Link> instead.
        </p>
      )}

      {status === 'done' && services.length > 0 && (
        <div className="results-layout">
          <div className="results-column">
            <SortControl
              value={sort}
              canSortByDistance={hasDistances(services)}
              onChange={changeSort}
            />
            <ul className="results-list" aria-label="Results list">
              {sorted.map((service) => (
                <li key={service.id}>
                  <ServiceCard service={service} />
                </li>
              ))}
            </ul>
          </div>
          <div className="results-map-wrap">
            <ResultsMap services={services} userPosition={location} />
          </div>
        </div>
      )}
    </section>
  )
}

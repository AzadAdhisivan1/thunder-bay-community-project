// Owner: Dhara (US-06). The user's position for distances, shared by every page.
// It comes from the browser ("Use my location") or from a typed address (/api/geocode),
// and is kept for this browser tab only. Never sent anywhere except with service requests.
import { createContext, useCallback, useContext, useMemo, useState } from 'react'
import { geocode } from '../api/client.js'

const STORAGE_KEY = 'thunderlink.location'

function readStored() {
  try {
    const value = JSON.parse(sessionStorage.getItem(STORAGE_KEY))
    return Number.isFinite(value?.lat) && Number.isFinite(value?.lng) ? value : null
  } catch {
    return null
  }
}

function store(value) {
  try {
    if (value) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(value))
    else sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Not stored: the location lasts until the page is reloaded.
  }
}

// Without a provider (e.g. in older tests) there is simply no location.
const noLocation = {
  location: null,
  status: 'idle',
  message: '',
  locateMe: () => {},
  locateAddress: async () => {},
  clear: () => {},
}

const LocationContext = createContext(noLocation)

export function LocationProvider({ children }) {
  const [location, setLocationState] = useState(readStored)
  const [status, setStatus] = useState('idle') // idle | locating | denied | error
  const [message, setMessage] = useState('')

  const setLocation = useCallback((value) => {
    setLocationState(value)
    store(value)
  }, [])

  const locateMe = useCallback(() => {
    if (!navigator.geolocation) {
      setStatus('denied')
      setMessage('Your browser cannot share your location. Type an address instead.')
      return
    }
    setStatus('locating')
    setMessage('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocation({
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          label: 'your location',
        })
        setStatus('idle')
      },
      () => {
        setStatus('denied')
        setMessage('Location access was denied. Type an address to see distances instead.')
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    )
  }, [setLocation])

  const locateAddress = useCallback(
    async (text) => {
      const address = text.trim()
      if (!address) {
        setMessage('Type an address first.')
        return
      }
      setStatus('locating')
      setMessage('')
      try {
        const found = await geocode(address)
        setLocation({ lat: found.lat, lng: found.lng, label: address })
        setStatus('idle')
      } catch (error) {
        setStatus('error')
        setMessage(error.status === 404 ? 'Address not found in the Thunder Bay area.' : 'Address lookup is unavailable, try again later.')
      }
    },
    [setLocation],
  )

  const clear = useCallback(() => {
    setLocation(null)
    setStatus('idle')
    setMessage('')
  }, [setLocation])

  const value = useMemo(
    () => ({ location, status, message, locateMe, locateAddress, clear }),
    [location, status, message, locateMe, locateAddress, clear],
  )
  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useUserLocation() {
  return useContext(LocationContext)
}

// { lat, lng } for api/client.js, or undefined so requests stay exactly as before.
export function nearOf(location) {
  return location ? { lat: location.lat, lng: location.lng } : undefined
}

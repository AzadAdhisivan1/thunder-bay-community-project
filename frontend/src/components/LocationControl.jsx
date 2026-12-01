// Owner: Dhara (US-06). "Use my location", or type an address when location is denied.
import { useState } from 'react'
import { useUserLocation } from '../context/LocationContext.jsx'

export default function LocationControl() {
  const { location, status, message, locateMe, locateAddress, clear } = useUserLocation()
  const [address, setAddress] = useState('')
  const showAddress = status === 'denied' || status === 'error' || address !== ''

  if (location) {
    return (
      <div className="location-control" aria-label="Location">
        <p className="location-current">
          Distances from <strong>{location.label}</strong>
        </p>
        <button type="button" className="link-button" onClick={clear}>
          Clear location
        </button>
      </div>
    )
  }

  return (
    <div className="location-control" aria-label="Location">
      <button type="button" onClick={locateMe} disabled={status === 'locating'}>
        {status === 'locating' ? 'Finding you…' : 'Use my location'}
      </button>
      <form
        className="location-address"
        onSubmit={(event) => {
          event.preventDefault()
          locateAddress(address)
        }}
      >
        <label htmlFor="location-address">{showAddress ? 'Or type an address' : 'or an address'}</label>
        <input
          id="location-address"
          type="text"
          value={address}
          placeholder="e.g. 500 Donald St E"
          onChange={(event) => setAddress(event.target.value)}
        />
        <button type="submit" disabled={status === 'locating'}>
          Set
        </button>
      </form>
      {message && (
        <p className="status status-error" role="alert">
          {message}
        </p>
      )}
    </div>
  )
}

// "0.4 km away" / "2.9 km away" (US-06), or null when there is no distance.
export function formatDistance(km) {
  return Number.isFinite(km) ? `${km.toFixed(1)} km away` : null
}

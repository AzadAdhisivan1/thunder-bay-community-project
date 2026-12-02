// Owner: Dhara (US-05).
// Leaflet map (react-leaflet) with OpenStreetMap tiles, centred on Thunder Bay.
// One marker per service; the popup shows the name and a link to /services/<id>.
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

export const THUNDER_BAY_CENTER = [48.3809, -89.2477]
const DEFAULT_ZOOM = 12

// Vite renames Leaflet's marker images, so point the default icon at the bundled files.
// Without the delete, Leaflet prefixes its own image folder and the icon URLs break.
delete L.Icon.Default.prototype._getIconUrl
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
})

function hasCoordinates(service) {
  return Number.isFinite(service?.latitude) && Number.isFinite(service?.longitude)
}

// Moves the map so every marker is visible whenever the results change.
function FitToMarkers({ positions }) {
  const map = useMap()
  const key = JSON.stringify(positions)

  useEffect(() => {
    if (positions.length === 0) {
      map.setView(THUNDER_BAY_CENTER, DEFAULT_ZOOM)
    } else if (positions.length === 1) {
      map.setView(positions[0], 15)
    } else {
      map.fitBounds(positions, { padding: [30, 30] })
    }
    // `key` changes only when the positions change, not on every render.
  }, [map, key])

  return null
}

// The user's own position (US-06): a different-looking marker so it isn't taken for a service.
const userIcon = L.divIcon({
  className: 'user-marker',
  html: '<span aria-hidden="true"></span>',
  iconSize: [18, 18],
  iconAnchor: [9, 9],
})

export default function ResultsMap({ services = [], userPosition = null }) {
  const mappable = services.filter(hasCoordinates)
  const user = hasCoordinates({ latitude: userPosition?.lat, longitude: userPosition?.lng })
    ? [userPosition.lat, userPosition.lng]
    : null
  // The view fits the results and the user, so both are visible.
  const positions = mappable.map((service) => [service.latitude, service.longitude])
  if (user) positions.push(user)

  return (
    <div className="results-map" aria-label="Map of results">
      <MapContainer
        center={THUNDER_BAY_CENTER}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom={false}
        style={{ height: '400px', width: '100%' }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {mappable.map((service) => (
          <Marker key={service.id} position={[service.latitude, service.longitude]}>
            <Popup>
              <strong>{service.name}</strong>
              <br />
              <Link to={`/services/${service.id}`}>View details</Link>
            </Popup>
          </Marker>
        ))}
        {user && (
          <Marker position={user} icon={userIcon} zIndexOffset={1000}>
            <Popup>
              <strong>You are here</strong>
            </Popup>
          </Marker>
        )}
        <FitToMarkers positions={positions} />
      </MapContainer>
    </div>
  )
}

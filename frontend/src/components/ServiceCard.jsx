// Owner: Kamakshi (US-02, US-03). Distance line: Dhara (US-06).
// One result in the list: name, category, address, distance when known, and a link to /services/<id>.
import { Link } from 'react-router-dom'
import { formatDistance } from './LocationControl.jsx'

export default function ServiceCard({ service, reason }) {
  const distance = formatDistance(service.distance_km)
  return (
    <article className="service-card">
      <h3 className="service-card-name">{service.name}</h3>
      {service.category?.name && <p className="service-card-category">{service.category.name}</p>}
      <p className="service-card-address">{service.address || 'Address not available'}</p>
      {distance && <p className="service-card-distance">{distance}</p>}
      {reason && <p className="service-card-reason">{reason}</p>}
      <Link className="service-card-link" to={`/services/${service.id}`}>
        View details<span className="visually-hidden"> for {service.name}</span>
      </Link>
    </article>
  )
}

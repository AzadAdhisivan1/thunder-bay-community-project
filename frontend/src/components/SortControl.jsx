// Owner: Kamakshi (US-08).
// "Sort by: Best match / Nearest / Name". Nearest is only offered when the results
// have distances, i.e. when the user shared a location.

export const SORTS = ['best', 'nearest', 'name']

export function hasDistances(services) {
  return services.some((service) => Number.isFinite(service.distance_km))
}

// The sort to use: an unknown value, or Nearest without a location, falls back to Best match.
export function effectiveSort(sort, services) {
  if (!SORTS.includes(sort)) return 'best'
  if (sort === 'nearest' && !hasDistances(services)) return 'best'
  return sort
}

// Best match keeps the server's order (keyword order today, US-08 ranking once
// /api/search/smart is in use). The others sort a copy; ties are broken by name, then id.
export function sortServices(services, sort) {
  const byName = (a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id - b.id
  if (sort === 'name') return [...services].sort(byName)
  if (sort === 'nearest') {
    const km = (service) => (Number.isFinite(service.distance_km) ? service.distance_km : Infinity)
    return [...services].sort((a, b) => km(a) - km(b) || byName(a, b))
  }
  return services
}

export default function SortControl({ value, canSortByDistance, onChange }) {
  return (
    <div className="sort-control">
      <label htmlFor="sort-select">Sort by</label>
      <select id="sort-select" value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="best">Best match</option>
        {canSortByDistance && <option value="nearest">Nearest</option>}
        <option value="name">Name</option>
      </select>
    </div>
  )
}

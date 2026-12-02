// Every call to the backend goes through this file. Endpoint shapes are in docs/api.md.
// Owner: Azad. Add new endpoints here (with a test in tests/client.test.js), not in pages.

const TOKEN_KEY = 'thunderlink.token'

// --- log-in token (US-09) ---
// Kept in localStorage so the user stays logged in after a refresh. Storage can be
// unavailable (private mode, blocked cookies), so every access is guarded.

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Not stored: the user stays logged in until the page is closed.
  }
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = {}
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const options = { method, headers }
  if (body !== undefined) options.body = JSON.stringify(body)
  // Plain GETs keep the exact Sprint 1 call shape: fetch(url).
  const response =
    method === 'GET' && !token ? await fetch(`/api${path}`) : await fetch(`/api${path}`, options)

  if (!response.ok) {
    let detail
    try {
      detail = (await response.json()).detail
    } catch {
      detail = undefined
    }
    // A token the server no longer accepts is useless; forget it so the UI shows "Log in".
    if (response.status === 401 && token) setToken(null)
    const error = new Error(typeof detail === 'string' ? detail : `Request failed: ${response.status}`)
    error.status = response.status
    error.detail = detail
    throw error
  }
  return response.status === 204 ? null : response.json()
}

// US-06. `near` is optional: { lat, lng } and, if wanted, maxKm.
// With it, each service comes back with distance_km and lists are nearest first.
function locationParams(near) {
  if (!near) return ''
  const params = new URLSearchParams({ lat: String(near.lat), lng: String(near.lng) })
  if (near.maxKm != null) params.set('max_km', String(near.maxKm))
  return `&${params}`
}

// US-02
export function getCategories() {
  return request('/categories')
}

// US-02 (+ US-06 distance)
export function getServicesByCategory(slug, near) {
  return request(`/services?category=${encodeURIComponent(slug)}${locationParams(near)}`)
}

// US-03 (+ US-06 distance)
export function searchServices(query, near) {
  return request(`/search?q=${encodeURIComponent(query)}${locationParams(near)}`)
}

// US-07 (+ US-06 distance, US-08 sort). Plain-language search, e.g. "food for students tonight".
// Returns { understood: { category, keywords, user_type }, results: [service], fallback }.
// sort: 'best' (default, ranked), 'nearest' (needs near) or 'name'. Logged-in searches are saved.
export function smartSearch(query, near, sort = 'best') {
  const sortParam = sort && sort !== 'best' ? `&sort=${encodeURIComponent(sort)}` : ''
  return request(`/search/smart?q=${encodeURIComponent(query)}${locationParams(near)}${sortParam}`)
}

// US-04 (+ US-06 distance). Throws an error with status 404 when the service doesn't exist.
export function getService(id, near) {
  const query = locationParams(near)
  return request(`/services/${encodeURIComponent(id)}${query ? `?${query.slice(1)}` : ''}`)
}

// --- accounts (US-09) ---

// Both return { access_token, token_type, user } and remember the token.
export async function register(email, password) {
  const data = await request('/auth/register', { method: 'POST', body: { email, password } })
  setToken(data.access_token)
  return data
}

export async function login(email, password) {
  const data = await request('/auth/login', { method: 'POST', body: { email, password } })
  setToken(data.access_token)
  return data
}

// Ends the session on the server too. The token is forgotten even if the server is unreachable.
export async function logout() {
  try {
    if (getToken()) await request('/auth/logout', { method: 'POST' })
  } finally {
    setToken(null)
  }
}

// The logged-in user ({ id, email, role, is_active, created_at }), or null for visitors.
export async function getMe() {
  if (!getToken()) return null
  try {
    return await request('/me')
  } catch (error) {
    if (error.status === 401 || error.status === 403) return null
    throw error
  }
}

// --- favourites (US-11) ---

export function getFavourites() {
  return request('/me/favourites')
}

export function saveFavourite(serviceId) {
  return request(`/me/favourites/${encodeURIComponent(serviceId)}`, { method: 'PUT' })
}

export function removeFavourite(serviceId) {
  return request(`/me/favourites/${encodeURIComponent(serviceId)}`, { method: 'DELETE' })
}

// --- preferences (US-12) ---

// { user_type, max_distance_km, categories: [{ id, name, slug }] }
export function getPreferences() {
  return request('/me/preferences')
}

// prefs: { user_type, max_distance_km, category_slugs: [...] }. Replaces all preferences.
export function savePreferences(prefs) {
  return request('/me/preferences', { method: 'PUT', body: prefs })
}

// US-10: admin listings. Authentication headers and API errors use request() above.
export const getAdminServices = () => request('/admin/services')
export const getAdminCategories = () => request('/admin/categories')
export const createAdminService = (service) => request('/admin/services', { method: 'POST', body: service })
export const updateAdminService = (id, service) => request(`/admin/services/${encodeURIComponent(id)}`, { method: 'PUT', body: service })
export const deleteAdminService = (id) => request(`/admin/services/${encodeURIComponent(id)}`, { method: 'DELETE' })
// Dhara owns this endpoint. The form remains usable when it has not been deployed yet.
export const suggestCategory = (name, description) => request('/admin/suggest-category', { method: 'POST', body: { name, description } })

// US-15: no password data is returned by these endpoints.
export const getAdminUsers = () => request('/admin/users')
export const setAdminUserActive = (id, isActive) => request(`/admin/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: { is_active: isActive } })

// US-06 (Dhara): an address near Thunder Bay -> { lat, lng, display_name }. 404 when not found.
export function geocode(address) {
  return request(`/geocode?q=${encodeURIComponent(address)}`)
}

// US-13 (Dhara): [{ service, reason }] for the logged-in user. `near` adds distances.
export function getRecommendations(near, limit = 6) {
  return request(`/me/recommendations?limit=${limit}${locationParams(near)}`)
}

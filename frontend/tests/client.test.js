import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  geocode,
  getCategories,
  getRecommendations,
  getFavourites,
  getMe,
  getPreferences,
  getService,
  getServicesByCategory,
  getToken,
  login,
  logout,
  register,
  removeFavourite,
  saveFavourite,
  savePreferences,
  searchServices,
  setToken,
  smartSearch,
} from '../src/api/client.js'

function mockFetch(status, body) {
  globalThis.fetch = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('api client', () => {
  it('encodes the search text in the URL', async () => {
    mockFetch(200, [])
    await searchServices('food bank')
    expect(fetch).toHaveBeenCalledWith('/api/search?q=food%20bank')
  })

  it('throws with status 404 when a service is missing', async () => {
    mockFetch(404, { detail: 'Service not found' })
    await expect(getService(999)).rejects.toMatchObject({ status: 404 })
  })
})

describe('api client with a location (US-06)', () => {
  const near = { lat: 48.3809, lng: -89.2477 }

  it('leaves the URLs unchanged without a location', async () => {
    mockFetch(200, [])
    await getServicesByCategory('food')
    await getService(3)
    expect(fetch).toHaveBeenNthCalledWith(1, '/api/services?category=food')
    expect(fetch).toHaveBeenNthCalledWith(2, '/api/services/3')
  })

  it('adds lat and lng to category results', async () => {
    mockFetch(200, [])
    await getServicesByCategory('food', near)
    expect(fetch).toHaveBeenCalledWith('/api/services?category=food&lat=48.3809&lng=-89.2477')
  })

  it('adds lat, lng and max_km to a search', async () => {
    mockFetch(200, [])
    await searchServices('food bank', { ...near, maxKm: 5 })
    expect(fetch).toHaveBeenCalledWith('/api/search?q=food%20bank&lat=48.3809&lng=-89.2477&max_km=5')
  })

  it('adds lat and lng to the details request', async () => {
    mockFetch(200, {})
    await getService(3, near)
    expect(fetch).toHaveBeenCalledWith('/api/services/3?lat=48.3809&lng=-89.2477')
  })
})

describe('api client accounts (US-09, US-11, US-12)', () => {
  afterEach(() => {
    localStorage.clear()
  })

  it('register and login remember the token', async () => {
    mockFetch(201, { access_token: 'abc', token_type: 'bearer', user: { email: 'a@b.com' } })
    const data = await register('a@b.com', 'password1')
    expect(data.user.email).toBe('a@b.com')
    expect(getToken()).toBe('abc')
    expect(fetch).toHaveBeenCalledWith('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'a@b.com', password: 'password1' }),
    })

    mockFetch(200, { access_token: 'def', token_type: 'bearer', user: {} })
    await login('a@b.com', 'password1')
    expect(getToken()).toBe('def')
  })

  it('sends the token with every request once logged in', async () => {
    setToken('abc')
    mockFetch(200, [])
    await getCategories()
    expect(fetch).toHaveBeenCalledWith('/api/categories', {
      method: 'GET',
      headers: { Authorization: 'Bearer abc' },
    })
  })

  it('a wrong password throws with the server message and stores no token', async () => {
    mockFetch(401, { detail: 'Incorrect email or password' })
    await expect(login('a@b.com', 'nope-nope')).rejects.toMatchObject({
      status: 401,
      message: 'Incorrect email or password',
    })
    expect(getToken()).toBeNull()
  })

  it('forgets a token the server rejects', async () => {
    setToken('expired')
    mockFetch(401, { detail: 'Session expired, please log in again' })
    await expect(getFavourites()).rejects.toMatchObject({ status: 401 })
    expect(getToken()).toBeNull()
  })

  it('logout tells the server and forgets the token', async () => {
    setToken('abc')
    mockFetch(204, null)
    await logout()
    expect(fetch).toHaveBeenCalledWith('/api/auth/logout', {
      method: 'POST',
      headers: { Authorization: 'Bearer abc' },
    })
    expect(getToken()).toBeNull()
  })

  it('logout forgets the token even if the server is down', async () => {
    setToken('abc')
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('offline'))
    await expect(logout()).rejects.toThrow('offline')
    expect(getToken()).toBeNull()
  })

  it('getMe is null for visitors without calling the server', async () => {
    mockFetch(200, {})
    expect(await getMe()).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('getMe returns the user, or null when the session ended', async () => {
    setToken('abc')
    mockFetch(200, { email: 'a@b.com', role: 'admin' })
    expect(await getMe()).toMatchObject({ role: 'admin' })
    mockFetch(403, { detail: 'Account is deactivated' })
    expect(await getMe()).toBeNull()
  })

  it('saves and removes favourites', async () => {
    setToken('abc')
    mockFetch(204, null)
    expect(await saveFavourite(7)).toBeNull()
    expect(fetch).toHaveBeenCalledWith('/api/me/favourites/7', {
      method: 'PUT',
      headers: { Authorization: 'Bearer abc' },
    })
    await removeFavourite(7)
    expect(fetch).toHaveBeenLastCalledWith('/api/me/favourites/7', {
      method: 'DELETE',
      headers: { Authorization: 'Bearer abc' },
    })
  })

  it('reads and saves preferences', async () => {
    setToken('abc')
    const prefs = { user_type: 'student', max_distance_km: 5, category_slugs: ['food'] }
    mockFetch(200, { ...prefs, categories: [] })
    await savePreferences(prefs)
    expect(fetch).toHaveBeenCalledWith('/api/me/preferences', {
      method: 'PUT',
      headers: { Authorization: 'Bearer abc', 'Content-Type': 'application/json' },
      body: JSON.stringify(prefs),
    })
    mockFetch(200, { user_type: 'student', max_distance_km: 5, categories: [] })
    expect((await getPreferences()).user_type).toBe('student')
  })

  it('keeps working when localStorage is blocked', async () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(getToken()).toBeNull()
    spy.mockRestore()
  })
})

describe('api client plain-language search (US-07)', () => {
  const near = { lat: 48.3809, lng: -89.2477 }
  const body = { understood: { category: null, keywords: [], user_type: null }, results: [], fallback: true }

  it('sends the sentence to /api/search/smart and returns the whole answer', async () => {
    mockFetch(200, body)
    await expect(smartSearch('food for students tonight')).resolves.toEqual(body)
    expect(fetch).toHaveBeenCalledWith('/api/search/smart?q=food%20for%20students%20tonight')
  })

  it('adds the location and a non-default sort', async () => {
    mockFetch(200, body)
    await smartSearch('shelter', { ...near, maxKm: 5 }, 'nearest')
    expect(fetch).toHaveBeenCalledWith(
      '/api/search/smart?q=shelter&lat=48.3809&lng=-89.2477&max_km=5&sort=nearest',
    )
  })

  it('leaves out sort=best because it is the default', async () => {
    mockFetch(200, body)
    await smartSearch('food', undefined, 'best')
    expect(fetch).toHaveBeenCalledWith('/api/search/smart?q=food')
  })

  it('sends the log-in token so the search is saved to history', async () => {
    setToken('abc')
    mockFetch(200, body)
    await smartSearch('food')
    expect(fetch).toHaveBeenCalledWith('/api/search/smart?q=food', {
      method: 'GET',
      headers: { Authorization: 'Bearer abc' },
    })
    setToken(null)
  })

  it('throws with the server detail on 422', async () => {
    mockFetch(422, { detail: 'Search query must not be blank' })
    await expect(smartSearch(' ')).rejects.toMatchObject({
      status: 422,
      message: 'Search query must not be blank',
    })
  })
})

describe('api client location and recommendations (US-06, US-13)', () => {
  it('looks up an address', async () => {
    mockFetch(200, { lat: 48.4, lng: -89.2, display_name: 'x' })
    await geocode('500 Donald St E')
    expect(fetch).toHaveBeenCalledWith('/api/geocode?q=500%20Donald%20St%20E')
  })

  it('asks for recommendations, with a location when given', async () => {
    mockFetch(200, [])
    await getRecommendations()
    expect(fetch).toHaveBeenCalledWith('/api/me/recommendations?limit=6')
    await getRecommendations({ lat: 48.38, lng: -89.25 }, 3)
    expect(fetch).toHaveBeenLastCalledWith('/api/me/recommendations?limit=3&lat=48.38&lng=-89.25')
  })
})

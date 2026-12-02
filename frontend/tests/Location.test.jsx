// US-06 "Use my location for distance" (Dhara).
// With location allowed or an address typed, results show distances and come nearest first;
// with location denied the user can type an address and results still show; the map shows them.
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import * as api from '../src/api/client.js'
import LocationControl, { formatDistance } from '../src/components/LocationControl.jsx'
import ServiceCard from '../src/components/ServiceCard.jsx'
import { LocationProvider } from '../src/context/LocationContext.jsx'
import ResultsPage from '../src/pages/ResultsPage.jsx'

vi.mock('../src/api/client.js', () => ({
  geocode: vi.fn(),
  getServicesByCategory: vi.fn(),
  searchServices: vi.fn(),
  smartSearch: vi.fn(),
}))

const mapProps = []
vi.mock('../src/components/ResultsMap.jsx', () => ({
  default: (props) => {
    mapProps.push(props)
    return (
      <div data-testid="map">
        {props.userPosition && <span>You are here</span>}
      </div>
    )
  },
}))

const food = { id: 1, name: 'Food', slug: 'food' }
const near = { id: 2, name: 'Near Food Bank', category: food, address: '1 A St', distance_km: 0.61 }
const far = { id: 3, name: 'Far Pantry', category: food, address: '2 B St', distance_km: 8.73 }

function allowLocation(lat = 48.3809, lng = -89.2477) {
  navigator.geolocation = {
    getCurrentPosition: vi.fn((ok) => ok({ coords: { latitude: lat, longitude: lng } })),
  }
}

function denyLocation() {
  navigator.geolocation = { getCurrentPosition: vi.fn((ok, fail) => fail({ code: 1 })) }
}

function renderResults(url = '/results?category=food') {
  return render(
    <LocationProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/results" element={<ResultsPage />} />
        </Routes>
      </MemoryRouter>
    </LocationProvider>,
  )
}

beforeEach(() => {
  sessionStorage.clear()
  mapProps.length = 0
  api.getServicesByCategory.mockImplementation((slug, where) =>
    Promise.resolve(where ? [near, far] : [{ ...far, distance_km: null }, { ...near, distance_km: null }]),
  )
})

afterEach(() => {
  vi.clearAllMocks()
  delete navigator.geolocation
})

describe('Use my location (US-06)', () => {
  it('without a location, results show as before with no distances', async () => {
    renderResults()
    expect(await screen.findByText('Far Pantry')).toBeInTheDocument()
    expect(api.getServicesByCategory).toHaveBeenCalledWith('food')
    expect(screen.queryByText(/km away/)).not.toBeInTheDocument()
    expect(screen.queryByText('You are here')).not.toBeInTheDocument()
  })

  it('with location allowed, every result shows its distance, nearest first, and the map shows the user', async () => {
    allowLocation()
    renderResults()
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }))

    await waitFor(() =>
      expect(api.getServicesByCategory).toHaveBeenLastCalledWith('food', { lat: 48.3809, lng: -89.2477 }),
    )
    expect(await screen.findByText('0.6 km away')).toBeInTheDocument()
    expect(screen.getByText('8.7 km away')).toBeInTheDocument()
    const names = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(names).toEqual(['Near Food Bank', 'Far Pantry'])
    expect(screen.getByText('You are here')).toBeInTheDocument()
    expect(screen.getByText(/Distances from/)).toHaveTextContent('Distances from your location')
  })

  it('with location denied, explains it and lets the user type an address instead', async () => {
    denyLocation()
    api.geocode.mockResolvedValue({ lat: 48.428, lng: -89.216, display_name: '500 Donald St E' })
    renderResults()
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Location access was denied')
    expect(await screen.findByText('Far Pantry')).toBeInTheDocument() // results still show

    fireEvent.change(screen.getByLabelText('Or type an address'), { target: { value: '500 Donald St E' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set' }))

    await waitFor(() => expect(api.geocode).toHaveBeenCalledWith('500 Donald St E'))
    await waitFor(() =>
      expect(api.getServicesByCategory).toHaveBeenLastCalledWith('food', { lat: 48.428, lng: -89.216 }),
    )
    expect(await screen.findByText('0.6 km away')).toBeInTheDocument()
    expect(screen.getByText(/Distances from/)).toHaveTextContent('500 Donald St E')
  })

  it('an unknown address shows a message and keeps the results', async () => {
    api.geocode.mockRejectedValue(Object.assign(new Error('Address not found'), { status: 404 }))
    renderResults()
    fireEvent.change(await screen.findByLabelText(/an address/), { target: { value: 'Nowhere Rd' } })
    fireEvent.click(screen.getByRole('button', { name: 'Set' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Address not found in the Thunder Bay area')
    expect(await screen.findByText('Far Pantry')).toBeInTheDocument()
  })

  it('clearing the location goes back to results without distances', async () => {
    allowLocation()
    renderResults()
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Clear location' }))
    await waitFor(() => expect(api.getServicesByCategory).toHaveBeenLastCalledWith('food'))
    expect(await screen.findByRole('button', { name: 'Use my location' })).toBeInTheDocument()
  })

  it('a typed search passes the location to plain-language search', async () => {
    allowLocation()
    api.smartSearch.mockResolvedValue({ results: [near], understood: {}, fallback: false })
    renderResults('/results?q=food')
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }))
    await waitFor(() =>
      expect(api.smartSearch).toHaveBeenLastCalledWith('food', { lat: 48.3809, lng: -89.2477 }),
    )
  })

  it('keeps the location for the tab', async () => {
    allowLocation()
    const { unmount } = renderResults()
    fireEvent.click(await screen.findByRole('button', { name: 'Use my location' }))
    await screen.findByText('Clear location')
    unmount()
    renderResults()
    expect(await screen.findByText('Clear location')).toBeInTheDocument()
  })
})

describe('distance formatting', () => {
  it('shows one decimal, or nothing without a distance', () => {
    expect(formatDistance(2.94)).toBe('2.9 km away')
    expect(formatDistance(0)).toBe('0.0 km away')
    expect(formatDistance(null)).toBeNull()
    expect(formatDistance(undefined)).toBeNull()
  })

  it('a service card shows the distance only when known', () => {
    const { rerender } = render(
      <MemoryRouter>
        <ServiceCard service={near} />
      </MemoryRouter>,
    )
    expect(screen.getByText('0.6 km away')).toBeInTheDocument()
    rerender(
      <MemoryRouter>
        <ServiceCard service={{ ...near, distance_km: null }} />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/km away/)).not.toBeInTheDocument()
  })

  it('works without a provider (no location, nothing breaks)', () => {
    render(<LocationControl />)
    expect(screen.getByRole('button', { name: 'Use my location' })).toBeInTheDocument()
  })
})

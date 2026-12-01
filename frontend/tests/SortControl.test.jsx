import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import * as api from '../src/api/client.js'
import { effectiveSort, sortServices } from '../src/components/SortControl.jsx'
import ResultsPage from '../src/pages/ResultsPage.jsx'

vi.mock('../src/api/client.js', () => ({
  getServicesByCategory: vi.fn(),
  searchServices: vi.fn(),
  smartSearch: vi.fn(),
}))

vi.mock('../src/components/ResultsMap.jsx', () => ({
  default: () => <div data-testid="results-map" />,
}))

const food = { id: 1, name: 'Food', slug: 'food' }
// Server (best match) order: Zulu, alpha, Mike.
const ranked = [
  { id: 3, name: 'Zulu Pantry', category: food, address: 'a' },
  { id: 1, name: 'alpha Kitchen', category: food, address: 'b' },
  { id: 2, name: 'Mike Market', category: food, address: 'c' },
]
const withDistances = [
  { ...ranked[0], distance_km: 4.2 },
  { ...ranked[1], distance_km: 9.1 },
  { ...ranked[2], distance_km: 0.8 },
]

// Typed searches go through /api/search/smart (US-07), which ranks on the server.
const smartAnswer = { understood: { category: food, keywords: [], user_type: null }, results: ranked, fallback: false }

function CurrentSearch() {
  return <p data-testid="search">{useLocation().search}</p>
}

function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="/results"
          element={
            <>
              <ResultsPage />
              <CurrentSearch />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  )
}

async function cardNames() {
  const list = await screen.findByRole('list', { name: /results list/i })
  return within(list)
    .getAllByRole('heading', { level: 3 })
    .map((heading) => heading.textContent)
}

afterEach(() => {
  vi.clearAllMocks()
})

describe('Sort by on the results page (US-08)', () => {
  it('starts on Best match and keeps the server order', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food')
    expect(await cardNames()).toEqual(['Zulu Pantry', 'alpha Kitchen', 'Mike Market'])
    expect(screen.getByLabelText('Sort by')).toHaveValue('best')
  })

  it('sorts by name and puts the choice in the URL', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food')
    await cardNames()

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'name' } })

    expect(await cardNames()).toEqual(['alpha Kitchen', 'Mike Market', 'Zulu Pantry'])
    expect(screen.getByTestId('search')).toHaveTextContent('?q=food&sort=name')
    // Changing the order doesn't fetch again.
    expect(api.smartSearch).toHaveBeenCalledTimes(1)
  })

  it('does not offer Nearest without a location', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food')
    await cardNames()
    const options = within(screen.getByLabelText('Sort by')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual(['Best match', 'Name'])
  })

  it('offers Nearest when results have distances and sorts closest first', async () => {
    api.getServicesByCategory.mockResolvedValue(withDistances)
    renderAt('/results?category=food')
    await cardNames()

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'nearest' } })

    expect(await cardNames()).toEqual(['Mike Market', 'Zulu Pantry', 'alpha Kitchen'])
  })

  it('falls back to Best match when the URL asks for Nearest without a location', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food&sort=nearest')
    expect(await cardNames()).toEqual(['Zulu Pantry', 'alpha Kitchen', 'Mike Market'])
    expect(screen.getByLabelText('Sort by')).toHaveValue('best')
  })

  it('keeps the sort from the URL when the page opens', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food&sort=name')
    expect(await cardNames()).toEqual(['alpha Kitchen', 'Mike Market', 'Zulu Pantry'])
  })

  it('removes sort from the URL when going back to Best match', async () => {
    api.smartSearch.mockResolvedValue(smartAnswer)
    renderAt('/results?q=food&sort=name')
    await cardNames()

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'best' } })

    expect(screen.getByTestId('search')).toHaveTextContent(/^\?q=food$/)
  })
})

describe('sortServices', () => {
  it('breaks ties by name, then id', () => {
    const tied = [
      { id: 2, name: 'Same', distance_km: 1 },
      { id: 1, name: 'Same', distance_km: 1 },
      { id: 3, name: 'Alpha', distance_km: 1 },
    ]
    expect(sortServices(tied, 'nearest').map((s) => s.id)).toEqual([3, 1, 2])
    expect(sortServices(tied, 'name').map((s) => s.id)).toEqual([3, 1, 2])
  })

  it('puts services without a distance last when sorting by nearest', () => {
    const mixed = [{ id: 1, name: 'A' }, { id: 2, name: 'B', distance_km: 3 }]
    expect(sortServices(mixed, 'nearest').map((s) => s.id)).toEqual([2, 1])
  })

  it('does not change the list it was given', () => {
    const list = [...ranked]
    sortServices(list, 'name')
    expect(list).toEqual(ranked)
  })

  it('treats unknown sorts as Best match', () => {
    expect(effectiveSort('random', ranked)).toBe('best')
    expect(effectiveSort(null, ranked)).toBe('best')
    expect(effectiveSort('name', ranked)).toBe('name')
  })
})

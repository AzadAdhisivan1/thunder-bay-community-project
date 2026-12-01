import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ResultsPage, { describeSearch } from '../src/pages/ResultsPage.jsx'
import { getServicesByCategory, searchServices, smartSearch } from '../src/api/client.js'

vi.mock('../src/api/client.js', () => ({
  getServicesByCategory: vi.fn(),
  searchServices: vi.fn(),
  smartSearch: vi.fn(),
}))

// Leaflet doesn't run in jsdom, so replace the map with a stub that shows what it was given.
vi.mock('../src/components/ResultsMap.jsx', () => ({
  default: ({ services }) => (
    <div data-testid="results-map">{services.map((s) => s.name).join(', ')}</div>
  ),
}))

const services = [
  {
    id: 1,
    name: 'Regional Food Distribution Association',
    category: { id: 1, name: 'Food', slug: 'food' },
    address: '570 Squier St, Thunder Bay, ON',
  },
  {
    id: 2,
    name: 'Dew Drop Inn',
    category: { id: 1, name: 'Food', slug: 'food' },
    address: '101 Simpson St, Thunder Bay, ON',
  },
]

const food = { id: 1, name: 'Food', slug: 'food' }

// The /api/search/smart answer shape (docs/api.md).
function smart(results, { category = null, userType = null, keywords = [], fallback = false } = {}) {
  return { understood: { category, keywords, user_type: userType }, results, fallback }
}

function renderAt(url) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/results" element={<ResultsPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('ResultsPage', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('shows a loading message while results load', () => {
    smartSearch.mockReturnValue(new Promise(() => {}))
    renderAt('/results?q=food')
    expect(screen.getByText(/loading results/i)).toBeInTheDocument()
  })

  it('shows category results as cards and on the map', async () => {
    getServicesByCategory.mockResolvedValue(services)
    renderAt('/results?category=food')

    const list = await screen.findByRole('list', { name: /results list/i })
    expect(within(list).getAllByRole('article')).toHaveLength(2)
    expect(within(list).getByText('Dew Drop Inn')).toBeInTheDocument()
    expect(getServicesByCategory).toHaveBeenCalledWith('food')
    expect(searchServices).not.toHaveBeenCalled()
    expect(smartSearch).not.toHaveBeenCalled()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(screen.getByTestId('results-map')).toHaveTextContent(
      'Regional Food Distribution Association, Dew Drop Inn',
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Category: Food')
  })

  it('searches with the text from the URL and shows it in the heading', async () => {
    smartSearch.mockResolvedValue(smart([services[0]]))
    renderAt('/results?q=food%20bank')

    expect(await screen.findByText('Regional Food Distribution Association', { selector: 'h3' }))
      .toBeInTheDocument()
    expect(smartSearch).toHaveBeenCalledWith('food bank')
    expect(searchServices).not.toHaveBeenCalled()
    expect(getServicesByCategory).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for "food bank"')
  })

  it('shows "No results found" with a link back to the categories', async () => {
    smartSearch.mockResolvedValue(smart([], { fallback: true }))
    renderAt('/results?q=zzzz')

    expect(await screen.findByText(/no results found/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /browse the categories/i })).toHaveAttribute(
      'href',
      '/#categories',
    )
    expect(screen.queryByRole('article')).not.toBeInTheDocument()
  })

  it('shows an error message when results fail to load', async () => {
    getServicesByCategory.mockRejectedValue(new Error('Request failed: 500'))
    renderAt('/results?category=food')
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load results/i)
  })

  it('loads new results when the URL changes', async () => {
    smartSearch
      .mockResolvedValueOnce(smart([services[0]]))
      .mockResolvedValueOnce(smart([services[1]]))
    renderAt('/results?q=food')
    expect(await screen.findByText('Regional Food Distribution Association', { selector: 'h3' }))
      .toBeInTheDocument()

    fireEvent.change(screen.getByLabelText(/search for a service/i), {
      target: { value: 'dew drop' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Search' }))

    expect(await screen.findByText('Dew Drop Inn', { selector: 'h3' })).toBeInTheDocument()
    expect(smartSearch).toHaveBeenLastCalledWith('dew drop')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for "dew drop"')
  })

  it('does not call the API when the URL has no search or category', () => {
    renderAt('/results')
    expect(screen.getByText(/browse the categories/i)).toBeInTheDocument()
    expect(searchServices).not.toHaveBeenCalled()
    expect(smartSearch).not.toHaveBeenCalled()
    expect(getServicesByCategory).not.toHaveBeenCalled()
  })
})

describe('ResultsPage plain-language search (US-07)', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  it('says which category and user type the sentence was understood as', async () => {
    smartSearch.mockResolvedValue(
      smart(services, { category: food, userType: 'student', keywords: ['tonight'] }),
    )
    renderAt('/results?q=food%20for%20students%20tonight')

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Showing Food services for: student',
    )
    expect(smartSearch).toHaveBeenCalledWith('food for students tonight')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
      'Results for "food for students tonight"',
    )
  })

  it('shows the ranked results in the order the server sent them', async () => {
    smartSearch.mockResolvedValue(smart([services[1], services[0]], { category: food }))
    renderAt('/results?q=food')

    const list = await screen.findByRole('list', { name: /results list/i })
    expect(within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      'Dew Drop Inn',
      'Regional Food Distribution Association',
    ])
    expect(screen.getByRole('status')).toHaveTextContent('Showing Food services')
    expect(screen.getByLabelText(/sort by/i)).toHaveValue('best')
  })

  it('still sorts smart results by name when asked', async () => {
    smartSearch.mockResolvedValue(smart([services[0], services[1]], { category: food }))
    renderAt('/results?q=food&sort=name')

    const list = await screen.findByRole('list', { name: /results list/i })
    expect(within(list).getAllByRole('heading', { level: 3 })[0]).toHaveTextContent('Dew Drop Inn')
  })

  it('says "Showing keyword results" when the server fell back', async () => {
    smartSearch.mockResolvedValue(smart([services[0]], { fallback: true }))
    renderAt('/results?q=qwerty%20food')

    expect(await screen.findByRole('status')).toHaveTextContent('Showing keyword results')
    expect(screen.getByText('Regional Food Distribution Association', { selector: 'h3' }))
      .toBeInTheDocument()
  })

  it('falls back to keyword search when plain-language search fails', async () => {
    smartSearch.mockRejectedValue(new Error('Request failed: 503'))
    searchServices.mockResolvedValue([services[1]])
    renderAt('/results?q=dew%20drop')

    expect(await screen.findByText('Dew Drop Inn', { selector: 'h3' })).toBeInTheDocument()
    expect(searchServices).toHaveBeenCalledWith('dew drop')
    expect(screen.getByRole('status')).toHaveTextContent('Showing keyword results')
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('shows the error message when both searches fail', async () => {
    smartSearch.mockRejectedValue(new Error('Request failed: 503'))
    searchServices.mockRejectedValue(new Error('Request failed: 500'))
    renderAt('/results?q=food')

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load results/i)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('shows no line when nothing was understood and there was no fallback', async () => {
    smartSearch.mockResolvedValue(smart([services[0]], { keywords: ['regional'] }))
    renderAt('/results?q=regional')

    expect(await screen.findByText('Regional Food Distribution Association', { selector: 'h3' }))
      .toBeInTheDocument()
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})

describe('describeSearch', () => {
  it('names the category and user type', () => {
    expect(describeSearch(smart([], { category: food, userType: 'senior' }))).toBe(
      'Showing Food services for: senior',
    )
  })

  it('handles a category or a user type on its own', () => {
    expect(describeSearch(smart([], { category: food }))).toBe('Showing Food services')
    expect(describeSearch(smart([], { userType: 'youth' }))).toBe('Showing services for: youth')
  })

  it('prefers the fallback message over anything understood', () => {
    expect(describeSearch(smart([], { category: food, fallback: true }))).toBe(
      'Showing keyword results',
    )
  })

  it('returns null when there is nothing to say', () => {
    expect(describeSearch(null)).toBeNull()
    expect(describeSearch(smart([]))).toBeNull()
  })
})

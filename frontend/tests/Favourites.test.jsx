import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App.jsx'
import * as api from '../src/api/client.js'
import FavouriteButton from '../src/components/FavouriteButton.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'
import FavouritesPage from '../src/pages/FavouritesPage.jsx'

vi.mock('../src/api/client.js', () => ({
  getCategories: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  getService: vi.fn(),
  getFavourites: vi.fn(),
  saveFavourite: vi.fn(),
  removeFavourite: vi.fn(),
  getPreferences: vi.fn(),
}))

const user = { id: 1, email: 'kam@example.com', role: 'user', is_active: true }

const foodBank = {
  id: 5,
  name: 'Regional Food Distribution Association',
  category: { id: 1, name: 'Food', slug: 'food' },
  address: '570 Squier St, Thunder Bay, ON',
  hours: null,
  phone: null,
  website: null,
  eligibility: null,
}
const shelter = {
  id: 9,
  name: 'Shelter House',
  category: { id: 2, name: 'Shelter', slug: 'shelter' },
  address: '420 George St, Thunder Bay, ON',
}

// The Save button is shown, but disabled, while the user's favourites load. Clicking it then
// does nothing, so wait until it is enabled (otherwise the test fails when the machine is busy).
async function readyButton(name) {
  const button = await screen.findByRole('button', { name })
  await waitFor(() => expect(button).toBeEnabled())
  return button
}

// A pretend server that remembers favourites, like the real /api/me/favourites.
function fakeFavouritesServer(initial = []) {
  let saved = [...initial]
  const all = [foodBank, shelter]
  api.getFavourites.mockImplementation(async () => [...saved])
  api.saveFavourite.mockImplementation(async (id) => {
    if (!saved.some((s) => s.id === id)) saved = [all.find((s) => s.id === id), ...saved]
    return null
  })
  api.removeFavourite.mockImplementation(async (id) => {
    saved = saved.filter((s) => s.id !== id)
    return null
  })
}

function renderWithAuth(ui, path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>{ui}</AuthProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.getCategories.mockResolvedValue([])
  api.getMe.mockResolvedValue(user)
  api.getService.mockResolvedValue(foodBank)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('Save button (US-11)', () => {
  it('shows "Log in to save" to visitors', async () => {
    api.getMe.mockResolvedValue(null)
    renderWithAuth(<FavouriteButton serviceId={5} />)
    expect(await screen.findByRole('link', { name: 'Log in to save' })).toHaveAttribute(
      'href',
      '/login',
    )
    expect(api.getFavourites).not.toHaveBeenCalled()
  })

  it('saves a service that is not saved yet', async () => {
    fakeFavouritesServer()
    renderWithAuth(<FavouriteButton serviceId={5} />)

    const button = await readyButton('Save')
    expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(button)

    expect(await screen.findByRole('button', { name: 'Saved' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(api.saveFavourite).toHaveBeenCalledWith(5)
  })

  it('shows "Saved" for a saved service and removes it when pressed', async () => {
    fakeFavouritesServer([foodBank])
    renderWithAuth(<FavouriteButton serviceId={5} />)

    fireEvent.click(await screen.findByRole('button', { name: 'Saved' }))

    expect(await screen.findByRole('button', { name: 'Save' })).toBeInTheDocument()
    expect(api.removeFavourite).toHaveBeenCalledWith(5)
  })

  it('shows an error and keeps the old state when saving fails', async () => {
    fakeFavouritesServer()
    api.saveFavourite.mockRejectedValue(new Error('Request failed: 500'))
    renderWithAuth(<FavouriteButton serviceId={5} />)

    fireEvent.click(await readyButton('Save'))

    expect(await screen.findByRole('alert')).toHaveTextContent(/could not save/i)
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument()
  })
})

describe('My favourites page (US-11)', () => {
  it('lists saved services as cards', async () => {
    fakeFavouritesServer([shelter, foodBank])
    renderWithAuth(<FavouritesPage />)

    const list = await screen.findByRole('list', { name: 'Saved services' })
    expect(within(list).getAllByRole('article')).toHaveLength(2)
    expect(within(list).getByText('Shelter House', { selector: 'h3' })).toBeInTheDocument()
  })

  it('removes a service when Remove is pressed', async () => {
    fakeFavouritesServer([shelter, foodBank])
    renderWithAuth(<FavouritesPage />)

    fireEvent.click(await screen.findByRole('button', { name: 'Remove Shelter House' }))

    expect(await screen.findByText('Regional Food Distribution Association', { selector: 'h3' })).toBeInTheDocument()
    expect(screen.queryByText('Shelter House', { selector: 'h3' })).not.toBeInTheDocument()
    expect(api.removeFavourite).toHaveBeenCalledWith(9)
  })

  it('explains what to do when nothing is saved', async () => {
    fakeFavouritesServer([])
    renderWithAuth(<FavouritesPage />)
    expect(await screen.findByText(/haven't saved any services yet/i)).toBeInTheDocument()
  })

  it('shows an error when favourites fail to load', async () => {
    api.getFavourites.mockRejectedValue(new Error('Request failed: 500'))
    renderWithAuth(<FavouritesPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load your favourites/i)
  })
})

describe('saving and removing a favourite end to end (US-11 acceptance)', () => {
  it('a saved service appears on My favourites and can be removed', async () => {
    fakeFavouritesServer()
    render(
      <MemoryRouter initialEntries={['/services/5']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.click(await readyButton('Save'))
    await screen.findByRole('button', { name: 'Saved' })

    fireEvent.click(within(screen.getByRole('banner')).getByRole('link', { name: 'Favourites' }))
    expect(await screen.findByRole('heading', { name: 'My favourites' })).toBeInTheDocument()
    expect(await screen.findByText('Regional Food Distribution Association', { selector: 'h3' })).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Regional Food Distribution Association' }),
    )
    expect(await screen.findByText(/haven't saved any services yet/i)).toBeInTheDocument()
  })
})

import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App.jsx'
import * as api from '../src/api/client.js'
import PreferencesPage, { distanceProblem } from '../src/pages/PreferencesPage.jsx'

vi.mock('../src/api/client.js', () => ({
  getCategories: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  getPreferences: vi.fn(),
  savePreferences: vi.fn(),
  getFavourites: vi.fn(),
}))

const user = { id: 1, email: 'kam@example.com', role: 'user', is_active: true }
const categories = [
  { id: 1, name: 'Food', slug: 'food' },
  { id: 3, name: 'Health', slug: 'health' },
  { id: 2, name: 'Shelter', slug: 'shelter' },
]
const noPreferences = { user_type: null, max_distance_km: null, categories: [] }

// A pretend server that keeps preferences per account, like /api/me/preferences.
function fakePreferencesServer() {
  let stored = noPreferences
  api.getPreferences.mockImplementation(async () => stored)
  api.savePreferences.mockImplementation(async (prefs) => {
    stored = {
      user_type: prefs.user_type,
      max_distance_km: prefs.max_distance_km,
      categories: categories.filter((c) => prefs.category_slugs.includes(c.slug)),
    }
    return stored
  })
}

function renderPage() {
  return render(
    <MemoryRouter>
      <PreferencesPage />
    </MemoryRouter>,
  )
}

beforeEach(() => {
  api.getCategories.mockResolvedValue(categories)
  api.getMe.mockResolvedValue(user)
  api.logout.mockResolvedValue(undefined)
  api.getPreferences.mockResolvedValue(noPreferences)
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('Preferences page (US-12)', () => {
  it('shows the saved user type, distance and categories', async () => {
    api.getPreferences.mockResolvedValue({
      user_type: 'student',
      max_distance_km: 5,
      categories: [categories[0]],
    })
    renderPage()

    expect(await screen.findByLabelText('I am a')).toHaveValue('student')
    expect(screen.getByLabelText('Max distance (km)')).toHaveValue(5)
    expect(screen.getByLabelText('Food')).toBeChecked()
    expect(screen.getByLabelText('Health')).not.toBeChecked()
  })

  it('offers every user type and a checkbox per category', async () => {
    renderPage()
    const select = await screen.findByLabelText('I am a')
    const options = within(select).getAllByRole('option').map((option) => option.value)
    expect(options).toEqual(['', 'general', 'student', 'senior', 'youth', 'newcomer', 'family'])
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
  })

  it('saves the chosen preferences', async () => {
    fakePreferencesServer()
    renderPage()

    fireEvent.change(await screen.findByLabelText('I am a'), { target: { value: 'senior' } })
    fireEvent.change(screen.getByLabelText('Max distance (km)'), { target: { value: '10' } })
    fireEvent.click(screen.getByLabelText('Health'))
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Preferences saved')
    expect(api.savePreferences).toHaveBeenCalledWith({
      user_type: 'senior',
      max_distance_km: 10,
      category_slugs: ['health'],
    })
  })

  it('saves an empty distance and no user type as "no preference"', async () => {
    fakePreferencesServer()
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Save preferences' }))

    await screen.findByRole('status')
    expect(api.savePreferences).toHaveBeenCalledWith({
      user_type: null,
      max_distance_km: null,
      category_slugs: [],
    })
  })

  it('does not save a distance outside 1 to 100 km', async () => {
    renderPage()

    fireEvent.change(await screen.findByLabelText('Max distance (km)'), { target: { value: '150' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Max distance must be between 1 and 100 km',
    )
    expect(api.savePreferences).not.toHaveBeenCalled()
  })

  it('shows the server message when saving fails', async () => {
    api.savePreferences.mockRejectedValue(new Error('Unknown category: parks'))
    renderPage()

    fireEvent.click(await screen.findByRole('button', { name: 'Save preferences' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Unknown category: parks')
  })

  it('shows an error when preferences fail to load', async () => {
    api.getPreferences.mockRejectedValue(new Error('Request failed: 500'))
    renderPage()
    expect(await screen.findByRole('alert')).toHaveTextContent(/could not load your preferences/i)
  })
})

describe('distanceProblem', () => {
  it('accepts blank and 1 to 100, and rejects anything else', () => {
    expect(distanceProblem('')).toBe('')
    expect(distanceProblem('1')).toBe('')
    expect(distanceProblem('100')).toBe('')
    expect(distanceProblem('2.5')).toBe('')
    expect(distanceProblem('0')).not.toBe('')
    expect(distanceProblem('101')).not.toBe('')
    expect(distanceProblem('abc')).not.toBe('')
  })
})

describe('preferences after logging out and back in (US-12 acceptance)', () => {
  it('are still there', async () => {
    fakePreferencesServer()
    api.login.mockResolvedValue({ access_token: 't', token_type: 'bearer', user })
    render(
      <MemoryRouter initialEntries={['/preferences']}>
        <App />
      </MemoryRouter>,
    )

    fireEvent.change(await screen.findByLabelText('I am a'), { target: { value: 'student' } })
    fireEvent.click(screen.getByLabelText('Food'))
    fireEvent.click(screen.getByRole('button', { name: 'Save preferences' }))
    await screen.findByRole('status')

    const header = within(screen.getByRole('banner'))
    fireEvent.click(header.getByRole('button', { name: 'Log out' }))
    fireEvent.click(await header.findByRole('link', { name: 'Log in' }))

    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'kam@example.com' },
    })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'longenough1' } })
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

    fireEvent.click(await header.findByRole('link', { name: 'Preferences' }))
    expect(await screen.findByLabelText('I am a')).toHaveValue('student')
    expect(screen.getByLabelText('Food')).toBeChecked()
  })
})

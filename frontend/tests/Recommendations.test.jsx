// US-13 "Recommended for you" on the home page (Dhara).
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import * as api from '../src/api/client.js'
import Recommendations from '../src/components/Recommendations.jsx'
import { AuthProvider } from '../src/context/AuthContext.jsx'

vi.mock('../src/api/client.js', () => ({
  getMe: vi.fn(),
  getRecommendations: vi.fn(),
  login: vi.fn(),
  logout: vi.fn(),
  register: vi.fn(),
}))

const food = { id: 1, name: 'Food', slug: 'food' }

function renderHome() {
  return render(
    <AuthProvider>
      <MemoryRouter>
        <Recommendations />
      </MemoryRouter>
    </AuthProvider>,
  )
}

afterEach(() => vi.clearAllMocks())

describe('Recommended for you (US-13)', () => {
  it('shows recommendations with their reasons to a logged-in user', async () => {
    api.getMe.mockResolvedValue({ id: 1, email: 'student@example.com', role: 'user' })
    api.getRecommendations.mockResolvedValue([
      { service: { id: 5, name: 'Campus Food Pantry', category: food, address: '1 A St' }, reason: 'Because you chose Food' },
      { service: { id: 6, name: 'Walk-in Clinic', category: food, address: '2 B St' }, reason: 'Popular with other users' },
    ])
    renderHome()
    expect(await screen.findByRole('heading', { name: 'Recommended for you' })).toBeInTheDocument()
    // The heading shows while the list is still loading, so wait for the list itself.
    expect(await screen.findByText('Campus Food Pantry')).toBeInTheDocument()
    expect(screen.getByText('Because you chose Food')).toBeInTheDocument()
    expect(screen.getByText('Popular with other users')).toBeInTheDocument()
  })

  it('shows nothing to visitors and does not call the API', async () => {
    api.getMe.mockResolvedValue(null)
    renderHome()
    await vi.waitFor(() => expect(api.getMe).toHaveBeenCalled())
    expect(screen.queryByText('Recommended for you')).not.toBeInTheDocument()
    expect(api.getRecommendations).not.toHaveBeenCalled()
  })

  it('suggests setting preferences when there is nothing to recommend', async () => {
    api.getMe.mockResolvedValue({ id: 1, email: 'a@b.com', role: 'user' })
    api.getRecommendations.mockResolvedValue([])
    renderHome()
    expect(await screen.findByText(/Set your preferences/)).toBeInTheDocument()
  })

  it('hides the section if recommendations fail to load', async () => {
    api.getMe.mockResolvedValue({ id: 1, email: 'a@b.com', role: 'user' })
    api.getRecommendations.mockRejectedValue(new Error('down'))
    renderHome()
    await vi.waitFor(() => expect(api.getRecommendations).toHaveBeenCalled())
    expect(screen.queryByText('Recommended for you')).not.toBeInTheDocument()
  })
})

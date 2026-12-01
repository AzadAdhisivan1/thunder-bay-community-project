import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App.jsx'

// The home page loads categories. These tests only check routing, so the fake
// request never finishes and doesn't update the page after the checks run.
vi.mock('../src/api/client.js', () => ({
  getCategories: vi.fn(() => new Promise(() => {})),
  getServicesByCategory: vi.fn().mockResolvedValue([]),
  searchServices: vi.fn().mockResolvedValue([]),
  smartSearch: vi.fn().mockResolvedValue({ understood: {}, results: [], fallback: false }),
  getService: vi.fn().mockResolvedValue(null),
  // Same for the logged-in check: the header stays in its loading state.
  getMe: vi.fn(() => new Promise(() => {})),
}))

describe('App', () => {
  it('shows the home page at /', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByText('Thunder Link')).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /find community services/i }),
    ).toBeInTheDocument()
  })

  it('shows a not-found message for unknown pages', () => {
    render(
      <MemoryRouter initialEntries={['/does-not-exist']}>
        <App />
      </MemoryRouter>,
    )
    expect(screen.getByText(/page not found/i)).toBeInTheDocument()
  })
})

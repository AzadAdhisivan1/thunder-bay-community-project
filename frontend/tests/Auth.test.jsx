import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../src/App.jsx'
import * as api from '../src/api/client.js'

vi.mock('../src/api/client.js', () => ({
  getCategories: vi.fn(),
  getAdminServices: vi.fn(),
  getMe: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  getFavourites: vi.fn(),
  getPreferences: vi.fn(),
}))

const user = { id: 1, email: 'kam@example.com', role: 'user', is_active: true }
const admin = { ...user, id: 2, email: 'boss@example.com', role: 'admin' }

function apiError(message, status) {
  return Object.assign(new Error(message), { status, detail: message })
}

function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

function header() {
  return within(screen.getByRole('banner'))
}

function fillIn(email, password) {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: password } })
}

beforeEach(() => {
  api.getCategories.mockResolvedValue([])
  api.getAdminServices.mockResolvedValue([])
  api.getMe.mockResolvedValue(null)
  api.logout.mockResolvedValue(undefined)
  api.getFavourites.mockResolvedValue([])
  api.getPreferences.mockResolvedValue({ user_type: null, max_distance_km: null, categories: [] })
})

afterEach(() => {
  vi.clearAllMocks()
})

describe('header', () => {
  it('shows Log in and Sign up to visitors', async () => {
    renderApp()
    expect(await header().findByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
    expect(header().getByRole('link', { name: 'Sign up' })).toHaveAttribute('href', '/signup')
    expect(header().queryByRole('button', { name: 'Log out' })).not.toBeInTheDocument()
  })

  it('shows the email and Log out to a logged-in user, without an Admin link', async () => {
    api.getMe.mockResolvedValue(user)
    renderApp()
    expect(await header().findByText('kam@example.com')).toBeInTheDocument()
    expect(header().getByRole('button', { name: 'Log out' })).toBeInTheDocument()
    expect(header().queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
    expect(header().queryByRole('link', { name: 'Log in' })).not.toBeInTheDocument()
  })

  it('shows an Admin link to admins', async () => {
    api.getMe.mockResolvedValue(admin)
    renderApp()
    expect(await header().findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
  })
})

describe('sign up', () => {
  it('logs you in after signing up with 8 or more characters', async () => {
    api.register.mockResolvedValue({ access_token: 't', token_type: 'bearer', user })
    renderApp('/signup')
    await screen.findByRole('heading', { name: 'Sign up' })

    fillIn('kam@example.com', 'longenough1')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await header().findByText('kam@example.com')).toBeInTheDocument()
    expect(api.register).toHaveBeenCalledWith('kam@example.com', 'longenough1')
    // Back on the home page.
    expect(screen.getByRole('heading', { name: /find community services/i })).toBeInTheDocument()
  })

  it('shows the server message when the password is too short', async () => {
    api.register.mockRejectedValue(apiError('Password must be at least 8 characters', 422))
    renderApp('/signup')
    await screen.findByRole('heading', { name: 'Sign up' })

    fillIn('kam@example.com', 'short')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Password must be at least 8 characters',
    )
    expect(header().getByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })

  it('shows the server message when the email is already taken', async () => {
    api.register.mockRejectedValue(apiError('An account with this email already exists', 409))
    renderApp('/signup')
    await screen.findByRole('heading', { name: 'Sign up' })

    fillIn('kam@example.com', 'longenough1')
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists',
    )
  })
})

describe('log in', () => {
  it('shows "Incorrect email or password" for a wrong password', async () => {
    api.login.mockRejectedValue(apiError('Incorrect email or password', 401))
    renderApp('/login')
    await screen.findByRole('heading', { name: 'Log in' })

    fillIn('kam@example.com', 'wrong-password')
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(header().getByRole('link', { name: 'Log in' })).toBeInTheDocument()
  })

  it('does not send the form when a field is empty', async () => {
    renderApp('/login')
    await screen.findByRole('heading', { name: 'Log in' })

    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email and password')
    expect(api.login).not.toHaveBeenCalled()
  })
})

describe('log out', () => {
  it('returns to visitor mode', async () => {
    api.getMe.mockResolvedValue(user)
    renderApp('/results')
    fireEvent.click(await header().findByRole('button', { name: 'Log out' }))

    expect(await header().findByRole('link', { name: 'Log in' })).toBeInTheDocument()
    expect(header().queryByText('kam@example.com')).not.toBeInTheDocument()
    expect(api.logout).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('heading', { name: /find community services/i })).toBeInTheDocument()
  })
})

describe('pages that need an account', () => {
  it('sends a visitor who opens Favourites to Log in, then back to Favourites', async () => {
    api.login.mockResolvedValue({ access_token: 't', token_type: 'bearer', user })
    renderApp('/favourites')

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    fillIn('kam@example.com', 'longenough1')
    fireEvent.click(within(screen.getByRole('main')).getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('heading', { name: 'My favourites' })).toBeInTheDocument()
  })

  it('sends a visitor who opens Preferences to Log in', async () => {
    renderApp('/preferences')
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  })

  it('lets a logged-in user open Favourites straight away', async () => {
    api.getMe.mockResolvedValue(user)
    renderApp('/favourites')
    expect(await screen.findByRole('heading', { name: 'My favourites' })).toBeInTheDocument()
  })

  it('keeps users who are not admins out of the admin pages', async () => {
    api.getMe.mockResolvedValue(user)
    renderApp('/admin')
    expect(await screen.findByRole('alert')).toHaveTextContent('Admins only')
  })

  it('lets admins open the admin pages', async () => {
    api.getMe.mockResolvedValue(admin)
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'Manage listings' })).toBeInTheDocument()
  })
})

import { fireEvent, render, screen, within } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import UserList from '../src/pages/admin/UserList.jsx'
import * as api from '../src/api/client.js'
vi.mock('../src/api/client.js', () => ({ getAdminUsers: vi.fn(), setAdminUserActive: vi.fn() }))
vi.mock('../src/context/AuthContext.jsx', () => ({ useAuth: () => ({ user: { id:1,role:'admin' } }) }))
const self = { id:1,email:'admin@example.com',role:'admin',is_active:true,created_at:'2026-01-01' }
const user = { id:2,email:'user@example.com',role:'user',is_active:true,created_at:'2026-01-02' }
beforeEach(() => { vi.resetAllMocks(); api.getAdminUsers.mockResolvedValue([user,self]) })
it('lists accounts without secrets and cannot deactivate itself', async () => {
  render(<UserList />)
  expect(await screen.findByText('admin@example.com')).toBeInTheDocument()
  expect(screen.getByText('Your account')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Deactivate admin@example.com' })).not.toBeInTheDocument()
  expect(screen.getByRole('table')).not.toHaveTextContent(/password|hash/i)
})
it('cancels then confirms deactivation and reactivation', async () => {
  api.setAdminUserActive.mockImplementation(async (id, active) => ({ ...user, is_active:active }))
  render(<UserList />)
  fireEvent.click(await screen.findByRole('button', { name:'Deactivate user@example.com' }))
  fireEvent.click(screen.getByRole('button', { name:'Cancel' }))
  expect(api.setAdminUserActive).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name:'Deactivate user@example.com' }))
  fireEvent.click(screen.getByRole('button', { name:'Confirm change' }))
  fireEvent.click(await screen.findByRole('button', { name:'Reactivate user@example.com' }))
  fireEvent.click(screen.getByRole('button', { name:'Confirm change' }))
  expect(await screen.findByRole('button', { name:'Deactivate user@example.com' })).toBeInTheDocument()
  expect(api.setAdminUserActive).toHaveBeenNthCalledWith(1,2,false)
  expect(api.setAdminUserActive).toHaveBeenNthCalledWith(2,2,true)
})
it('shows API failure without pretending status changed', async () => {
  api.setAdminUserActive.mockRejectedValue(new Error('Permission denied'))
  render(<UserList />)
  fireEvent.click(await screen.findByRole('button', { name:'Deactivate user@example.com' }))
  fireEvent.click(screen.getByRole('button', { name:'Confirm change' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Permission denied')
  expect(within(screen.getByRole('table')).getByRole('button', { name:'Deactivate user@example.com' })).toBeInTheDocument()
})
it('shows load errors', async () => {
  api.getAdminUsers.mockRejectedValue(new Error('Offline'))
  render(<UserList />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Offline')
})

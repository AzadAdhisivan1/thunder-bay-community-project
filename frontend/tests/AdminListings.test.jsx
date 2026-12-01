import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, expect, it, vi } from 'vitest'
import * as api from '../src/api/client.js'
import ServiceList from '../src/pages/admin/ServiceList.jsx'
import ServiceForm from '../src/pages/admin/ServiceForm.jsx'
import RequireAuth from '../src/components/RequireAuth.jsx'
import { useAuth } from '../src/context/AuthContext.jsx'

vi.mock('../src/api/client.js', () => ({ getAdminServices: vi.fn(), deleteAdminService: vi.fn(),
  getAdminCategories: vi.fn(), getService: vi.fn(), suggestCategory: vi.fn(), createAdminService: vi.fn(), updateAdminService: vi.fn() }))
vi.mock('../src/context/AuthContext.jsx', () => ({ useAuth: vi.fn() }))
const cats = [{ id: 1, name: 'Food', slug: 'food' }, { id: 2, name: 'Shelter', slug: 'shelter' }]
const service = { id: 1, name: 'Test Centre', category: cats[0], address: 'Test street', latitude: 48.38, longitude: -89.24, last_updated: '2020-01-01', is_stale: true, hours: 'Old hours' }
beforeEach(() => {
  vi.resetAllMocks()
  api.getAdminCategories.mockResolvedValue(cats)
  api.getService.mockResolvedValue(service)
  api.getAdminServices.mockResolvedValue([service])
  api.deleteAdminService.mockResolvedValue(null)
  api.createAdminService.mockResolvedValue(service)
  api.updateAdminService.mockResolvedValue(service)
  useAuth.mockReturnValue({ user: { role: 'admin' }, loading: false })
})
function form(path='/admin/services/new') {
  render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/admin/services/new" element={<ServiceForm />} />
    <Route path="/admin/services/:id/edit" element={<ServiceForm />} />
    <Route path="/admin" element={<p>Listing saved</p>} />
  </Routes></MemoryRouter>)
}
async function fill() {
  await screen.findByLabelText('Name')
  for (const [label,value] of Object.entries({ Name: 'Demo', Address: 'Test street', Latitude: '48.38', Longitude: '-89.24', Category: 'food' })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
}
it('shows stale listings and cancels or confirms deletion', async () => {
  render(<MemoryRouter><ServiceList /></MemoryRouter>)
  expect(await screen.findByText('Stale')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Delete Test Centre' }))
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
  expect(api.deleteAdminService).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Delete Test Centre' }))
  fireEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm delete' }))
  expect(await screen.findByText('No listings yet.')).toBeInTheDocument()
  expect(api.deleteAdminService).toHaveBeenCalledWith(1)
})
it('keeps the listing when delete fails and shows the error', async () => {
  api.deleteAdminService.mockRejectedValue(new Error('Delete failed'))
  render(<MemoryRouter><ServiceList /></MemoryRouter>)
  fireEvent.click(await screen.findByRole('button', { name: 'Delete Test Centre' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirm delete' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed')
  expect(screen.getByRole('table')).toHaveTextContent('Test Centre')
})
it('creates a listing with nullable optional values', async () => {
  form(); await fill()
  fireEvent.click(screen.getByRole('button', { name: 'Save listing' }))
  expect(await screen.findByText('Listing saved')).toBeInTheDocument()
  expect(api.createAdminService).toHaveBeenCalledWith(expect.objectContaining({ name: 'Demo', latitude: 48.38, description: null, category_slug: 'food' }))
})
it('edits loaded hours and shows validation errors without navigating', async () => {
  api.updateAdminService.mockRejectedValue(Object.assign(new Error('Conflict'), { detail: [{ loc: ['body','name'], msg: 'Duplicate' }] }))
  form('/admin/services/1/edit')
  expect(await screen.findByLabelText('Name')).toHaveValue('Test Centre')
  fireEvent.change(screen.getByRole('textbox', { name: 'Hours', exact: true }), { target: { value: 'Monday 9–5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save listing' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('name: Duplicate')
  expect(api.updateAdminService).toHaveBeenCalledWith('1', expect.objectContaining({ hours: 'Monday 9–5' }))
})
it('prefills a suggestion but saves the administrator’s override', async () => {
  api.suggestCategory.mockResolvedValue({ category: cats[0] })
  form(); await fill()
  fireEvent.click(screen.getByRole('button', { name: 'Suggest category' }))
  await screen.findByText(/Suggested Food/)
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'shelter' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save listing' }))
  await screen.findByText('Listing saved')
  expect(api.createAdminService).toHaveBeenCalledWith(expect.objectContaining({ category_slug: 'shelter' }))
})
it('does not overwrite a category chosen while a suggestion is loading', async () => {
  let resolve
  api.suggestCategory.mockReturnValue(new Promise(r => { resolve = r }))
  form(); await fill()
  fireEvent.click(screen.getByRole('button', { name: 'Suggest category' }))
  fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'shelter' } })
  resolve({ category: cats[0] })
  await screen.findByText(/your category choice was kept/)
  expect(screen.getByLabelText('Category')).toHaveValue('shelter')
})
it.each(['low', 'error'])('allows manual category when suggestion is %s', async mode => {
  if (mode === 'low') api.suggestCategory.mockResolvedValue({ category: null })
  else api.suggestCategory.mockRejectedValue(new Error('Not found'))
  form(); await fill()
  fireEvent.click(screen.getByRole('button', { name: 'Suggest category' }))
  expect(await screen.findByRole('status')).toHaveTextContent(/choose a category/i)
  expect(screen.getByLabelText('Category')).toHaveValue('food')
})
it('shows a missing edit target instead of a writable form', async () => {
  api.getService.mockRejectedValue(new Error('Service not found'))
  form('/admin/services/999/edit')
  expect(await screen.findByRole('alert')).toHaveTextContent('Service not found')
  expect(screen.queryByRole('button', { name: 'Save listing' })).not.toBeInTheDocument()
})
it.each([null, { role: 'user' }])('blocks admin pages for %s', async user => {
  useAuth.mockReturnValue({ user, loading: false })
  render(<MemoryRouter initialEntries={['/admin']}><Routes>
    <Route path="/admin" element={<RequireAuth role="admin"><ServiceList /></RequireAuth>} />
    <Route path="/login" element={<p>Log in first</p>} />
  </Routes></MemoryRouter>)
  expect(await screen.findByText(user ? 'Admins only.' : 'Log in first')).toBeInTheDocument()
  expect(api.getAdminServices).not.toHaveBeenCalled()
})

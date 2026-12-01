import { afterEach, expect, it, vi } from 'vitest'
import * as api from '../src/api/client.js'

afterEach(() => { vi.restoreAllMocks(); localStorage.clear() })

it.each([
  ['getAdminServices', [], 'GET', '/admin/services', undefined],
  ['getAdminCategories', [], 'GET', '/admin/categories', undefined],
  ['createAdminService', [{ name: 'Test' }], 'POST', '/admin/services', { name: 'Test' }],
  ['updateAdminService', [7, { name: 'Edited' }], 'PUT', '/admin/services/7', { name: 'Edited' }],
  ['deleteAdminService', [7], 'DELETE', '/admin/services/7', undefined],
  ['suggestCategory', ['Test', 'Description'], 'POST', '/admin/suggest-category', { name: 'Test', description: 'Description' }],
])('%s sends the admin token and contract', async (fn, args, method, path, body) => {
  api.setToken('test-token')
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: method === 'DELETE' ? 204 : 200, json: async () => [] })
  await api[fn](...args)
  expect(fetch).toHaveBeenCalledWith(`/api${path}`, {
    method, headers: { Authorization: 'Bearer test-token', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  })
})

it('reads users and patches only active status', async () => {
  api.setToken('test-token')
  globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => [] })
  await api.getAdminUsers()
  expect(fetch).toHaveBeenLastCalledWith('/api/admin/users', { method: 'GET', headers: { Authorization: 'Bearer test-token' } })
  await api.setAdminUserActive(5, false)
  expect(fetch).toHaveBeenLastCalledWith('/api/admin/users/5', { method: 'PATCH', headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' }, body: '{"is_active":false}' })
})

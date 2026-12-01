import { useEffect, useState } from 'react'
import { getAdminUsers, setAdminUserActive } from '../../api/client.js'
import { useAuth } from '../../context/AuthContext.jsx'

export default function UserList() {
  const { user: currentUser } = useAuth()
  const [users, setUsers] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    getAdminUsers().then(data => { if (active) setUsers(data) })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [])
  async function apply() {
    setBusy(true); setError('')
    try {
      const updated = await setAdminUserActive(pending.id, !pending.is_active)
      setUsers(items => items.map(item => item.id === updated.id ? updated : item))
      setPending(null)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    <h1>Manage users</h1>
    <p>Deactivating an account ends its active sessions. Reactivation allows a new login.</p>
    {error && <p role="alert" className="status-error">{error}</p>}
    {!users && !error && <p role="status">Loading users…</p>}
    {pending && <div role="alertdialog" aria-label="Confirm account status change" className="admin-confirm">
      <p>{pending.is_active ? 'Deactivate' : 'Reactivate'} <strong>{pending.email}</strong>?</p>
      <button disabled={busy} onClick={apply}>{busy ? 'Updating…' : 'Confirm change'}</button>
      <button disabled={busy} onClick={() => setPending(null)}>Cancel</button>
    </div>}
    {users?.length === 0 && <p>No users found.</p>}
    {users?.length > 0 && <table className="admin-table">
      <caption>Accounts — newest first</caption>
      <thead><tr><th>Email</th><th>Role</th><th>Status</th><th>Created</th><th>Actions</th></tr></thead>
      <tbody>{users.map(user => <tr key={user.id}>
        <td data-label="Email">{user.email}</td><td data-label="Role">{user.role}</td>
        <td data-label="Status">{user.is_active ? 'Active' : 'Inactive'}</td>
        <td data-label="Created">{new Date(user.created_at).toLocaleDateString()}</td>
        <td data-label="Actions">{user.id === currentUser?.id ? 'Your account' :
          <button disabled={busy} onClick={() => setPending(user)}>{user.is_active ? 'Deactivate' : 'Reactivate'} <span className="visually-hidden">{user.email}</span></button>}</td>
      </tr>)}</tbody>
    </table>}
  </>
}

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteAdminService, getAdminServices } from '../../api/client.js'

export default function ServiceList() {
  const [services, setServices] = useState(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    getAdminServices().then(data => { if (active) setServices(data) })
      .catch(e => { if (active) setError(e.message) })
    return () => { active = false }
  }, [])
  async function remove() {
    setBusy(true); setError('')
    try {
      await deleteAdminService(pending.id)
      setServices(items => items.filter(item => item.id !== pending.id))
      setPending(null)
    } catch (e) { setError(e.message) }
    finally { setBusy(false) }
  }
  return <>
    <h1>Manage listings</h1>
    <p>Review listings marked stale; their information was last updated more than six months ago.</p>
    <p><Link to="/admin/services/new">Add a listing</Link></p>
    {error && <p role="alert" className="status-error">{error}</p>}
    {!services && !error && <p role="status">Loading listings…</p>}
    {pending && <div className="admin-confirm" role="alertdialog" aria-label="Confirm listing deletion">
      <p>Delete <strong>{pending.name}</strong>? This also removes it from users’ favourites.</p>
      <button disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Confirm delete'}</button>
      <button disabled={busy} onClick={() => setPending(null)}>Cancel</button>
    </div>}
    {services?.length === 0 && <p>No listings yet.</p>}
    {services?.length > 0 && <table className="admin-table">
      <caption>Service listings — stale entries first</caption>
      <thead><tr><th>Name</th><th>Category</th><th>Last updated</th><th>Actions</th></tr></thead>
      <tbody>{services.map(service => <tr key={service.id} className={service.is_stale ? 'is-stale' : ''}>
        <td data-label="Name">{service.name}{service.is_stale && <strong className="stale-label">Stale</strong>}</td>
        <td data-label="Category">{service.category.name}</td>
        <td data-label="Last updated">{new Date(service.last_updated).toLocaleDateString()}</td>
        <td data-label="Actions"><Link to={`/admin/services/${service.id}/edit`}>Edit <span className="visually-hidden">{service.name}</span></Link>{' '}
          <button onClick={() => setPending(service)} disabled={busy}>Delete <span className="visually-hidden">{service.name}</span></button></td>
      </tr>)}</tbody>
    </table>}
  </>
}

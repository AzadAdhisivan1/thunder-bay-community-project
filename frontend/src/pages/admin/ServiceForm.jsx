import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createAdminService, getAdminCategories, getService, suggestCategory, updateAdminService } from '../../api/client.js'

const empty = { name: '', category_slug: '', address: '', latitude: '', longitude: '', description: '', hours: '', phone: '', website: '', eligibility: '' }
const optional = ['description', 'hours', 'phone', 'website', 'eligibility']

export default function ServiceForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState(empty)
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [suggesting, setSuggesting] = useState(false)
  const categoryVersion = useRef(0)
  const requestVersion = useRef(0)
  useEffect(() => {
    let active = true
    setLoading(true); setError(''); setNotice('')
    categoryVersion.current += 1
    requestVersion.current += 1
    Promise.all([getAdminCategories(), id ? getService(id) : Promise.resolve(null)])
      .then(([cats, service]) => {
        if (!active) return
        setCategories(cats)
        setForm(service ? { ...empty, ...Object.fromEntries(Object.keys(empty).map(k => [k, service[k] ?? ''])), category_slug: service.category.slug } : empty)
      }).catch(e => { if (active) setError(e.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false; requestVersion.current += 1 }
  }, [id])
  function change(event) {
    const { name, value } = event.target
    if (name === 'category_slug') categoryVersion.current += 1
    // Ignore a response for an earlier description/name.
    if (name === 'name' || name === 'description') requestVersion.current += 1
    setForm(current => ({ ...current, [name]: value }))
  }
  async function suggest() {
    const categoryAtStart = categoryVersion.current
    const request = ++requestVersion.current
    setSuggesting(true); setNotice('')
    try {
      const result = await suggestCategory(form.name, form.description || null)
      if (request !== requestVersion.current) return
      if (result.category && categories.some(c => c.slug === result.category.slug)) {
        if (categoryAtStart === categoryVersion.current) {
          setForm(current => ({ ...current, category_slug: result.category.slug }))
          setNotice(`Suggested ${result.category.name}. You can choose a different category.`)
        } else setNotice(`Suggested ${result.category.name}; your category choice was kept.`)
      } else setNotice('No confident suggestion. Please choose a category.')
    } catch {
      if (request === requestVersion.current) setNotice('Category suggestions are unavailable. Please choose a category manually.')
    } finally { setSuggesting(false) }
  }
  async function save(event) {
    event.preventDefault()
    setSaving(true); setError(''); requestVersion.current += 1
    const data = { ...form, latitude: Number(form.latitude), longitude: Number(form.longitude) }
    optional.forEach(key => { data[key] = form[key].trim() || null })
    try {
      if (id) await updateAdminService(id, data)
      else await createAdminService(data)
      navigate('/admin')
    } catch (e) {
      setError(Array.isArray(e.detail) ? e.detail.map(item => `${item.loc.at(-1)}: ${item.msg}`).join('; ') : e.message)
    } finally { setSaving(false) }
  }
  if (loading) return <p role="status">Loading form…</p>
  if (!categories.length) return <><p role="alert">{error || 'No categories are available. Load the service data first.'}</p><Link to="/admin">Back to listings</Link></>
  return <>
    <h1>{id ? 'Edit listing' : 'Add a listing'}</h1>
    {error && <p role="alert" className="status-error">{error}</p>}
    <form className="admin-form" onSubmit={save}>
      <fieldset disabled={saving}>
        <div className="admin-field"><label htmlFor="admin-name">Name</label><input id="admin-name" name="name" required maxLength={200} value={form.name} onChange={change} /></div>
        <div className="admin-field"><label htmlFor="admin-description">Description</label><textarea id="admin-description" name="description" value={form.description} onChange={change} /></div>
        <button type="button" disabled={suggesting || !form.name.trim()} onClick={suggest}>{suggesting ? 'Suggesting…' : 'Suggest category'}</button>
        {notice && <p role="status">{notice}</p>}
        <div className="admin-field"><label htmlFor="admin-category">Category</label><select id="admin-category" name="category_slug" required value={form.category_slug} onChange={change}>
          <option value="">Choose a category</option>{categories.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}
        </select></div>
        <div className="admin-field"><label htmlFor="admin-address">Address</label><input id="admin-address" name="address" required maxLength={300} value={form.address} onChange={change} /></div>
        <div className="admin-coordinates">
          <div className="admin-field"><label htmlFor="admin-latitude">Latitude</label><input id="admin-latitude" name="latitude" type="number" step="any" min="-90" max="90" required value={form.latitude} onChange={change} /></div>
          <div className="admin-field"><label htmlFor="admin-longitude">Longitude</label><input id="admin-longitude" name="longitude" type="number" step="any" min="-180" max="180" required value={form.longitude} onChange={change} /></div>
        </div>
        <div className="admin-field"><label htmlFor="admin-hours">Hours</label><textarea id="admin-hours" name="hours" value={form.hours} onChange={change} /></div>
        <div className="admin-field"><label htmlFor="admin-phone">Phone</label><input id="admin-phone" name="phone" type="tel" maxLength={50} value={form.phone} onChange={change} /></div>
        <div className="admin-field"><label htmlFor="admin-website">Website</label><input id="admin-website" name="website" type="url" maxLength={300} value={form.website} onChange={change} /></div>
        <div className="admin-field"><label htmlFor="admin-eligibility">Eligibility</label><textarea id="admin-eligibility" name="eligibility" value={form.eligibility} onChange={change} /></div>
        <button type="submit">{saving ? 'Saving…' : 'Save listing'}</button>{' '}<Link to="/admin">Cancel</Link>
      </fieldset>
    </form>
  </>
}

// Owner: Kamakshi (US-12).
// User type, max distance and favourite categories. Saved on the server, so they are
// still there after logging out and back in.
import { useEffect, useState } from 'react'
import { getCategories, getPreferences, savePreferences } from '../api/client.js'

export const USER_TYPES = [
  { value: 'general', label: 'General' },
  { value: 'student', label: 'Student' },
  { value: 'senior', label: 'Senior' },
  { value: 'youth', label: 'Youth' },
  { value: 'newcomer', label: 'Newcomer' },
  { value: 'family', label: 'Family' },
]

// Returns an error message, or '' when the distance is fine. Blank means "no limit".
export function distanceProblem(text) {
  if (text.trim() === '') return ''
  const km = Number(text)
  if (!Number.isFinite(km) || km < 1 || km > 100) return 'Max distance must be between 1 and 100 km'
  return ''
}

export default function PreferencesPage() {
  const [categories, setCategories] = useState([])
  const [userType, setUserType] = useState('')
  const [maxKm, setMaxKm] = useState('')
  const [chosen, setChosen] = useState([])
  const [status, setStatus] = useState('loading')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  function showSaved(prefs) {
    setUserType(prefs.user_type || '')
    setMaxKm(prefs.max_distance_km == null ? '' : String(prefs.max_distance_km))
    setChosen((prefs.categories || []).map((category) => category.slug))
  }

  useEffect(() => {
    let ignore = false
    Promise.all([getPreferences(), getCategories()])
      .then(([prefs, allCategories]) => {
        if (ignore) return
        setCategories(allCategories)
        showSaved(prefs)
        setStatus('ready')
      })
      .catch(() => {
        if (!ignore) setStatus('error')
      })
    return () => {
      ignore = true
    }
  }, [])

  function toggleCategory(slug) {
    setMessage('')
    setChosen((current) =>
      current.includes(slug) ? current.filter((item) => item !== slug) : [...current, slug],
    )
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    const problem = distanceProblem(maxKm)
    if (problem) {
      setError(problem)
      return
    }
    setError('')
    setStatus('saving')
    try {
      const saved = await savePreferences({
        user_type: userType || null,
        max_distance_km: maxKm.trim() === '' ? null : Number(maxKm),
        category_slugs: chosen,
      })
      showSaved(saved)
      setMessage('Preferences saved')
    } catch (err) {
      setError(err?.message || 'Could not save your preferences. Please try again.')
    }
    setStatus('ready')
  }

  if (status === 'loading') {
    return (
      <section className="preferences-page">
        <h1>Preferences</h1>
        <p className="status">Loading your preferences...</p>
      </section>
    )
  }

  if (status === 'error') {
    return (
      <section className="preferences-page">
        <h1>Preferences</h1>
        <p className="status status-error" role="alert">
          Could not load your preferences. Please try again later.
        </p>
      </section>
    )
  }

  return (
    <section className="preferences-page">
      <h1>Preferences</h1>
      <form className="prefs-form" onSubmit={handleSubmit} noValidate>
        <label htmlFor="pref-user-type">I am a</label>
        <select
          id="pref-user-type"
          value={userType}
          onChange={(event) => {
            setUserType(event.target.value)
            setMessage('')
          }}
        >
          <option value="">No preference</option>
          {USER_TYPES.map((type) => (
            <option key={type.value} value={type.value}>
              {type.label}
            </option>
          ))}
        </select>

        <label htmlFor="pref-max-km">Max distance (km)</label>
        <input
          id="pref-max-km"
          type="number"
          inputMode="decimal"
          min="1"
          max="100"
          placeholder="No limit"
          value={maxKm}
          onChange={(event) => {
            setMaxKm(event.target.value)
            setMessage('')
          }}
          aria-describedby="pref-max-km-hint"
        />
        <p id="pref-max-km-hint" className="hint">
          1 to 100 km. Leave empty for no limit.
        </p>

        <fieldset className="prefs-categories">
          <legend>Categories I care about</legend>
          {categories.map((category) => (
            <label key={category.slug} className="checkbox">
              <input
                type="checkbox"
                checked={chosen.includes(category.slug)}
                onChange={() => toggleCategory(category.slug)}
              />
              {category.name}
            </label>
          ))}
        </fieldset>

        {error && (
          <p className="status status-error" role="alert">
            {error}
          </p>
        )}
        {message && (
          <p className="status status-success" role="status">
            {message}
          </p>
        )}
        <button type="submit" className="button" disabled={status === 'saving'}>
          {status === 'saving' ? 'Saving...' : 'Save preferences'}
        </button>
      </form>
    </section>
  )
}

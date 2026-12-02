# API contract

Base URL: `/api`. The frontend calls these through `frontend/src/api/client.js`. Live docs are at http://localhost:8000/docs once the backend is running.

If you change anything here, update this file in the same PR.

## Service object

Every endpoint that returns services uses this shape:

```json
{
  "id": 1,
  "name": "Regional Food Distribution Association",
  "category": { "id": 1, "name": "Food", "slug": "food" },
  "description": "Food bank and emergency food hampers.",
  "address": "570 Squier St, Thunder Bay, ON",
  "latitude": 48.4071,
  "longitude": -89.2537,
  "hours": "Mon-Fri 9:00-16:00",
  "phone": "807-555-0100",
  "website": "https://example.org",
  "eligibility": "Open to everyone",
  "last_updated": "2026-10-26T12:00:00Z",
  "distance_km": 2.91
}
```

`description`, `hours`, `phone`, `website` and `eligibility` can be `null`. The UI shows "Not available" for these (US-04).

`distance_km` (US-06) is the straight-line distance in kilometres, rounded to 2 decimals, from the location sent with the request. It is `null` when no location was sent.

## Endpoints

| Method | Path | Story | Returns |
|---|---|---|---|
| GET | `/api/health` | – | `{"status": "ok"}` |
| GET | `/api/categories` | US-02 | List of `{id, name, slug}`; only categories with at least one service |
| GET | `/api/services?category=<slug>` | US-02 | List of services in that category (all services if no category) |
| GET | `/api/search?q=<text>` | US-03 | Services whose name, category or description match `q`; `[]` if none |
| GET | `/api/services/{id}` | US-04 | One service, or `404 {"detail": "Service not found"}` |

### Location (US-06)

`/api/services`, `/api/search` and `/api/services/{id}` accept these optional query parameters:

| Parameter | Meaning |
|---|---|
| `lat`, `lng` | The user's position (WGS 84). Must be sent together. `lat` −90 to 90, `lng` −180 to 180 |
| `max_km` | Only services within this many km (more than 0, at most 100). Needs `lat` and `lng`. Ignored by `/api/services/{id}`, so a details page always opens |

With a location, every service has `distance_km` and lists are sorted **nearest first** (ties by name, then id). Without one, the responses are exactly as in Sprint 1.

```
GET /api/search?q=food%20bank&lat=48.3809&lng=-89.2477&max_km=5
```

In the frontend, pass `{ lat, lng, maxKm }` as the last argument of `getServicesByCategory`, `searchServices` or `getService` in `api/client.js`.

### Errors

- `lat` without `lng` (or the reverse), out-of-range values, `max_km` without a location, or `max_km` outside 0–100 → `422`
- Missing, empty, or whitespace-only `q` on `/api/search` → `422`
- Unknown service id → `404 {"detail": "Service not found"}`
- Non-integer service id → `422`

### Matching and ordering

- Categories and services are returned by name, then id for stable ordering. Empty categories are omitted.
- Category filtering uses the exact category slug; an unknown or empty slug returns `[]`.
- Search trims surrounding whitespace and matches a case-insensitive literal substring in the service name, category name, or description. A multiword query such as `food bank` matches that phrase within any one field.
- `%`, `_`, and `/` in search input are literal characters, not SQL wildcards. Null descriptions do not prevent matches in the other fields. A service matching multiple fields appears only once.

---

# Sprint 3 contract (US-07 to US-15)

Written **before** the code, so the backend and frontend can be built in parallel (lesson from Sprint 2). Status: ✅ built and tested on `main` · 📝 agreed, not built yet (owner in brackets). If you need to change a shape, change it here first in your PR and tell the person who uses it.

## Accounts (US-09) ✅

Send the token from register/login on every request: `Authorization: Bearer <access_token>`. `api/client.js` does this for you. Tokens last 24 hours.

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/auth/register` | `{email, password}` | `201 {access_token, token_type: "bearer", user}` · `409` email taken · `422` bad email or password under 8 characters |
| POST | `/api/auth/login` | `{email, password}` | `200 {access_token, token_type, user}` · `401 "Incorrect email or password"` · `403 "Account is deactivated"` |
| POST | `/api/auth/logout` | – | `204`; every token of this user stops working |
| GET | `/api/me` | – | `user` |

`user` is `{id, email, role: "user"|"admin", is_active, created_at}`. It never contains the password hash.

Errors on any protected endpoint: no/invalid/expired/logged-out token → `401`; deactivated account → `403 "Account is deactivated"`; not an admin on `/api/admin/*` → `403 "Admins only"`.

Backend helpers (`app/auth.py`): `Depends(get_current_user)` (must be logged in), `Depends(get_optional_user)` (visitors allowed, returns `None`), `Depends(require_admin)`. Create an admin with `docker compose exec backend python -m seed.create_admin <email>`.

## Favourites (US-11) ✅ and preferences (US-12) ✅

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/me/favourites` | – | services, most recently saved first |
| PUT | `/api/me/favourites/{service_id}` | – | `204` (saving twice is fine) · `404` no such service |
| DELETE | `/api/me/favourites/{service_id}` | – | `204` |
| GET | `/api/me/preferences` | – | `{user_type, max_distance_km, categories: [category]}` |
| PUT | `/api/me/preferences` | `{user_type, max_distance_km, category_slugs: []}` | same as GET. Replaces everything; `null`/`[]` clears |

`user_type` is one of `general`, `student`, `senior`, `youth`, `newcomer`, `family` (or `null`). `max_distance_km` is more than 0 and at most 100 (or `null`). Unknown category slugs → `422`.

Favourites and history are deleted automatically when the listing or the user is removed (`ON DELETE CASCADE`).

## Address lookup for location (US-06) ✅ [Dhara]

| Method | Path | Returns |
|---|---|---|
| GET | `/api/geocode?q=<address>` | `{lat, lng, display_name}` · `404 "Address not found"` · `503 "Address lookup is unavailable, try again later"` · `422` blank `q` |

Used when the user denies location or types an address instead. Calls Nominatim limited to the Thunder Bay area (`viewbox` + `bounded=1`), sends a `User-Agent` naming the app, waits at least 1 second between calls, and caches answers (same address → no second call).

## Plain-language search (US-07) 📝 [Santhosh] with ranking (US-08) ✅ [Kamakshi]

| Method | Path | Returns |
|---|---|---|
| GET | `/api/search/smart?q=<sentence>&lat=&lng=&max_km=&sort=best\|nearest\|name` | `{understood, results: [service], fallback}` |

```json
{
  "understood": {
    "category": { "id": 1, "name": "Food", "slug": "food" },
    "keywords": ["tonight", "student"],
    "user_type": "student"
  },
  "fallback": false,
  "results": [ { "...service object...": "", "distance_km": 0.61 } ]
}
```

- `understood.category` / `user_type` can be `null`; `keywords` can be `[]`.
- **Fallback (NFR-04):** if the parser or the ranking raises, or finds nothing usable, return the plain keyword results for the original text in keyword order with `fallback: true`. This endpoint must never return 500 because of the NLP step.
- `sort`: `best` (default, US-08 ranking), `nearest` (needs `lat`/`lng`, else `422`), `name`.
- Location parameters work exactly like `/api/search` (`routers/location.py`).
- **Logged in (optional token):** record the search with `crud.users.record_search(db, user, q, category_id)`; if the user saved `max_distance_km` and sent a location but no `max_km`, use their saved distance (US-12: "hides further results by default").
- Blank `q` → `422`. `/api/search` stays exactly as in Sprint 1.

Ranking (`app/nlp/ranking.py`, Kamakshi) ✅: a pure function, no database.

```python
from app.nlp.ranking import rank
rank(services, keywords, user_type=None, distances=None) -> list
# services:  Service objects (or dicts with the same fields)
# keywords:  list of words, e.g. understood["keywords"]
# user_type: "general" | "student" | "senior" | "youth" | "newcomer" | "family" | None
# distances: optional {service.id: distance_km}, e.g. {s.id: km for s, km in with_distance(...)}
```

Score per service: each keyword +3 in the name, else +2 in the category name, else +1 in the description; +2 when the eligibility fits `user_type` (e.g. "Seniors" for `senior`), −2 when it is for a different group ("youth only" for a senior; "open to everyone" is neutral); −0.1 per km when a distance is given. Ties by name, then id. Same input → same order.

## Recommendations (US-13) ✅ [Dhara]

| Method | Path | Returns |
|---|---|---|
| GET | `/api/me/recommendations?lat=&lng=&limit=6` | `[{service, reason}]` (login required) |

`reason` is a short sentence for the UI, e.g. `"Because you chose Food"`, `"Because you searched for Shelter services"`, `"Matches your recent searches"` (whole words only), `"Suits students"`, `"Popular with other users"`, or `"A place to start"` when nobody has saved anything yet. Use the user's preferences (`user_type`, categories), their recent searches (`crud.users.recent_searches`) and popularity (number of favourites). A brand-new user with no preferences or history gets the most popular services. Never recommend something already in their favourites. Respect `max_distance_km` when a location is given.

## Admin: listings (US-10, NFR-07) 📝 [Santhosh]

All `/api/admin/*` routes use `require_admin` on the whole router.

US-10 adds `GET /api/admin/categories` → `[{id, name, slug}]` including empty categories, so admins can assign a category even after its last service is removed. The public `/api/categories` still excludes empty categories. This additive endpoint is used only by the admin form.

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/admin/services` | – | services with `is_stale`; stale ones first |
| POST | `/api/admin/services` | `service_in` | `201 service` |
| PUT | `/api/admin/services/{id}` | `service_in` | `service` (`last_updated` refreshed) · `404` |
| DELETE | `/api/admin/services/{id}` | – | `204` · `404` |

`service_in` = `{name, category_slug, address, latitude, longitude, description, hours, phone, website, eligibility}` (last five optional). Same name + address as another listing → `409`. Unknown category → `422`. `is_stale` = `last_updated` older than 6 months. A new listing appears in `/api/search` straight away.

## Admin: category suggestion (US-14) ✅ [Dhara]

| Method | Path | Body | Returns |
|---|---|---|---|
| POST | `/api/admin/suggest-category` | `{name, description}` | `{category, confidence, alternatives: [{category, confidence}]}` |

`app/nlp/classifier.py`: Naive Bayes trained on the listings in the database (word counts from name + description), plain Python. `category` can be `null` when confidence is low. The admin form only pre-fills the suggestion; the admin's choice is what gets saved. Held-out accuracy (leave-one-out on the 50 real listings): 86%, target 75%; run `python ml/evaluate_classifier.py` for the per-category breakdown.

## Admin: users (US-15) 📝 [Santhosh]

| Method | Path | Body | Returns |
|---|---|---|---|
| GET | `/api/admin/users` | – | `[user]`, newest first (never hashes) |
| PATCH | `/api/admin/users/{id}` | `{is_active: bool}` | `user` · `404` · `409` "You can't deactivate your own account" |

Deactivating calls `crud.users.end_sessions(db, user)` so the user's tokens stop working at once; a deactivated user can't log in (`403`).

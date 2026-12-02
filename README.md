# Thunder Link: Thunder Bay Smart Community Services Locator

COMP 3415 Software Engineering, Lakehead University

Thunder Link helps people in Thunder Bay find community services (food banks, shelters, health care, recycling, employment support) from one place. Users can browse by category, search by keyword or in plain language, and see results on a map with distances.

| Member | Email | Main area |
|---|---|---|
| Azad Adhisivan | aadhisi1@lakeheadu.ca | Setup, Docker, CI, database, architecture |
| Dhara Satishbhai Patel | dpate303@lakeheadu.ca | Service data, map |
| Santhosh Sai Allada | sallada1@lakeheadu.ca | Backend API, backend tests |
| Kamakshi Borgohain | kborgoh1@lakeheadu.ca | Frontend pages, frontend tests |

---

## Who is doing what: Sprints 2 and 3 (to P4)

**Goal:** every story in the backlog (US-01 to US-15) working on `main`, tested, and demoable with `docker compose up`. The TA grades the repository and a live demo, so **a story only counts once its PR is merged into `main`**.

**Status on `main` (Dec 2, 73 of 73 points):** all 15 stories (US-01 to US-15) are done and merged. Details in [`docs/backlog.md`](docs/backlog.md).

**Rules for every PR**
- Branch from the latest `main`: `git checkout main && git pull && git checkout -b feature/us-07-smart-search`
- Build against the contract in [`docs/api.md`](docs/api.md) (Sprint 3 section). If you need a different shape, change `docs/api.md` in your PR and tell whoever uses it.
- Tests for every acceptance criterion; `pytest` (with the PostGIS line below) and `npm test` pass; CI green; one teammate approves.
- Open a **draft PR within 3 days** of starting, so the team can see progress.
- Check it in the browser (360 px phone width too) before asking for review.
- Commit from one GitHub account only. No AI co-author lines in commits or PRs.

### Azad: setup, database, accounts ✅
- [x] US-06 backend: PostGIS location column, distances, nearest first, radius (P3)
- [x] Migration `0003`: `users`, `favourites`, `user_categories`, `search_history`, all with `ON DELETE CASCADE`
- [x] US-09 backend: register, log in, log out (ends every session), bcrypt hashes, 24 h signed tokens, `get_current_user` / `get_optional_user` / `require_admin`, deactivation stops tokens at once
- [x] `python -m seed.create_admin <email>`
- [x] US-11 and US-12 APIs: `/api/me/favourites`, `/api/me/preferences`; `record_search()` / `recent_searches()` for US-07 and US-13
- [x] `api/client.js`: token handling, register/login/logout/getMe, favourites, preferences
- [x] Sprint 3 API contract for every remaining endpoint in `docs/api.md`
- [x] README demo walkthrough, backlog brought in line with `main`, Sprint 1 to 3 iteration reviews
- [ ] When the stories below are merged: architecture update, deployment

**Your files:** `backend/app/auth.py`, `backend/app/models/`, `backend/alembic/`, `backend/app/routers/auth.py`, `backend/app/routers/me.py`, `backend/app/crud/users.py`, `backend/seed/`, `frontend/src/api/client.js`, `.github/`, `docs/architecture.md`, `docs/api.md`

### Dhara: US-06 location UI, US-13 recommendations, US-14 category suggestion, backlog
**US-06 (finish the story):** `LocationControl` component + `LocationContext`: "Use my location" (`navigator.geolocation`), or type an address when location is denied (new `GET /api/geocode`, Nominatim, Thunder Bay only, cached, 1 request/second). Pass `{ lat, lng }` to the client functions; show "2.9 km away" on cards and the details page; "You are here" marker on `ResultsMap`; a short message when location is denied.
*Acceptance:* with location allowed or an address typed, every result shows its distance and the list is nearest first; with location denied the user can type an address, and results still show without it; the map shows the user's position.

**US-13:** `GET /api/me/recommendations` (`backend/app/crud/recommendations.py`): preferences + recent searches + popularity (favourite counts); new users get popular services; never already-saved ones. A "Recommended for you" section on the home page for logged-in users.
*Acceptance:* a student who chose Food gets Food/student services first with a reason; a new user gets popular services; saved services aren't repeated.

**US-14:** `backend/app/nlp/classifier.py`, Naive Bayes on name + description of the listings (plain Python, no ML libraries), and `POST /api/admin/suggest-category`. Santhosh's admin form calls it.
*Acceptance:* leave-one-out accuracy on the 50 listings is at least 75%; low confidence returns no suggestion; the admin's choice overrides the suggestion.

Also: keep [`docs/backlog.md`](docs/backlog.md) matching what is **merged** (not assigned).

**Your files:** `frontend/src/components/LocationControl.jsx`, `frontend/src/context/LocationContext.jsx`, `frontend/src/components/ResultsMap.jsx`, `backend/app/routers/geocode.py`, `backend/app/crud/recommendations.py`, `backend/app/nlp/classifier.py`, `ml/`, `docs/backlog.md`, their tests

### Santhosh: US-07 plain-language search, US-10 and US-15 admin, testing plan
**US-07:** `backend/app/nlp/parser.py` (rule-based: word → category map, stop words, user-type hints like "student", "senior") and `GET /api/search/smart` exactly as in `docs/api.md`. Call Kamakshi's `rank()`; on any parser or ranking error return keyword results with `fallback: true` (never 500). Logged-in users: `record_search()` and use their saved `max_distance_km`.
*Acceptance:* "I'm a student and I need food" returns Food services with student eligibility first; "somewhere to sleep tonight" returns Shelter; nonsense still returns keyword results; a parser or ranking error still returns results; blank query is 422.

**US-10 (+ NFR-07):** `backend/app/routers/admin.py` with `dependencies=[Depends(require_admin)]`: list (with `is_stale`, stale first), add, edit, remove listings. Admin pages in `frontend/src/pages/admin/` (list + form; the form calls `suggest-category`).
*Acceptance:* every admin route is 401 for visitors and 403 for normal users; a new listing appears in search at once; editing hours updates them and `last_updated`; listings older than 6 months are flagged.

**US-15:** list users (no hashes) and deactivate/reactivate (`end_sessions()` on deactivate; can't deactivate yourself). Users page under `/admin`.
*Acceptance:* admins see all users without passwords; a deactivated user can't log in and their open sessions stop; reactivating lets them log in again.

Also: add the Sprint 2 and 3 tests to [`docs/testing-plan.md`](docs/testing-plan.md).

**Your files:** `backend/app/nlp/parser.py`, `backend/app/crud/smart_search.py`, `backend/app/routers/search.py`, `backend/app/routers/admin.py`, `frontend/src/pages/admin/`, `docs/testing-plan.md`, their tests

### Kamakshi: US-08 ranking, and the account, favourites and preferences pages
**US-08:** `backend/app/nlp/ranking.py`, a pure `rank()` function as described in `docs/api.md`, plus unit tests. Results page: "Sort by: Best match / Nearest / Name" (Nearest only with a location).
*Acceptance:* on an equal match the closer service wins; for a senior, a seniors service ranks above a youth-only one; the same input gives the same order; a name match ranks above a description-only match.

**US-07 UI:** the results page uses `smartSearch` (add it to `api/client.js` with a test) and shows "Showing Food services for: student" from `understood`.

**US-09 UI:** `AuthContext` (uses `login`, `register`, `logout`, `getMe` from `api/client.js`), Log in and Sign up pages with the server's error messages, a header that shows the email + Log out (and an Admin link for admins), and pages that need an account redirect to Log in.
*Acceptance:* sign up with 8+ characters logs you in; a wrong password shows "Incorrect email or password"; log out returns you to visitor mode; visiting Favourites while logged out sends you to Log in.

**US-11 UI:** "Save" / "Saved" button on the details page and a My favourites page. **US-12 UI:** Preferences page (user type, max distance, categories).
*Acceptance:* a saved service appears on My favourites and can be removed; preferences are still there after logging out and in.

**Your files:** `backend/app/nlp/ranking.py`, `frontend/src/context/AuthContext.jsx`, `frontend/src/pages/` (Login, Signup, Favourites, Preferences, Results), `frontend/src/components/` (except `ResultsMap`, `LocationControl`), `frontend/tests/`

### Order of work
1. **Now (in parallel):** Kamakshi starts `rank()` (pure Python) and the account pages (the API is ready). Santhosh starts the parser and the admin API. Dhara starts the location UI and the classifier.
2. **Next:** Santhosh's `/api/search/smart` calls `rank()`; Kamakshi's results page calls `/api/search/smart`; Dhara builds recommendations on the history Santhosh records.
3. **Before the demo:** everything merged, the README demo walkthrough run start to finish in the browser, `docs/backlog.md` and `docs/testing-plan.md` updated.

---

## Who is doing what: Sprint 1 (P2)

Sprint goal (from P1 §7): `docker compose up` gives a working site with real Thunder Bay data where you can browse by category, search by keyword, see results on a map and open a details page. CI runs the tests on every pull request.

Tick a box in your PR when your task is done.

### Azad
- [x] Repo skeleton, Docker Compose (FastAPI + React/Vite + PostgreSQL/PostGIS)
- [x] GitHub Actions CI running pytest and Vitest on every PR
- [x] PR template, contributing guide
- [ ] Branch protection on `main` (1 approval + CI must pass)
- [x] Database schema for services and categories (US-01), shared with Dhara
- [x] Seed script `backend/seed/seed.py` that loads the CSV without duplicates (US-01), shared with Dhara
- [x] **Report:** architecture diagram and design notes in `docs/architecture.md` (P2.2)

**Your files:** `docker-compose.yml`, `.github/`, `backend/app/models/`, `backend/alembic/`, `backend/seed/seed.py`, `docs/architecture.md`

### Dhara
- [x] Collect around 50 checked Thunder Bay services into `backend/seed/data/services.csv` (US-01)
- [x] Geocode each address once with Nominatim and save lat/lng in the CSV (don't geocode on every run)
- [x] Leaflet map with OSM tiles, one marker per result, popup with name and link to details (US-05)
- [x] Tests for the map component
- [x] **Report:** updated product backlog in `docs/backlog.md` (P2.5)

**Your files:** `backend/seed/data/`, `backend/seed/geocode.py`, `frontend/src/components/ResultsMap.jsx`, `docs/backlog.md`

### Santhosh
- [x] `GET /api/categories`: only categories that have services (US-02)
- [x] `GET /api/services?category=<slug>` (US-02)
- [x] `GET /api/search?q=<text>`: matches name, category and description (US-03)
- [x] `GET /api/services/{id}` with 404 "Service not found" (US-04 API)
- [x] pytest tests for every endpoint, including the P1 acceptance criteria for US-03
- [x] **Report:** testing plan and test results in `docs/testing-plan.md` (P2.3)

**Your files:** `backend/app/routers/`, `backend/app/crud/`, `backend/tests/`, `docs/testing-plan.md`

### Kamakshi
- [x] Home page category list that links to results (US-02)
- [x] Search bar: empty input isn't sent, shows a "no results" message with a link to categories (US-03)
- [x] Results page list using `ServiceCard` (US-02, US-03)
- [x] Service details page: "Not available" for missing fields, "Service not found" for removed ones (US-04)
- [x] Vitest tests for the pages and components
- [x] US-08 ranking and Sort by (PR #13)
- [x] US-09 log in, sign up and account header (PR #11)
- [x] US-11, US-12 favourites and preferences pages (PRs #12, #18)
- [x] US-07 results page uses plain-language search (PR #20)
- [ ] **Report:** implementation summary (report §2)

**Your files:** `frontend/src/pages/`, `frontend/src/components/` (except `ResultsMap.jsx`), `frontend/tests/`

### Everyone
- [ ] Review at least one PR from someone else each week
- [ ] Iteration review in `docs/iteration-reviews/sprint-1.md` (P2.6), filled in together at the end of the sprint
- [ ] Be ready to demo and explain your own part to the TA

### Order of work
1. **Days 1–3:** Azad's skeleton is merged (this PR). Dhara starts the CSV. Santhosh and Kamakshi build against the contract in [`docs/api.md`](docs/api.md); Kamakshi can use fake data until the endpoints land.
2. **Days 4–10:** Feature PRs: seed script, endpoints, pages, map.
3. **Days 11–14:** Connect everything end to end, fix bugs, write the docs and the report.

The full backlog is in [`docs/backlog.md`](docs/backlog.md).

---

## Running the app

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) running.

```bash
docker compose up --build
```

- Website: http://localhost:5173
- API and interactive docs: http://localhost:8000/docs
- Health check: http://localhost:8000/api/health

Load the 50 Thunder Bay services into the database (run this once after the first start, and again whenever `services.csv` changes):

```bash
docker compose exec backend python -m seed.seed
```

It's safe to run more than once: new services are added, changed ones are updated, and nothing is duplicated. It prints what it did, e.g. `categories created: 10, services created: 50, updated: 0, unchanged: 0`.

Create an admin account for the admin pages (US-10, US-15). It asks for a password; running it on an existing account makes that account an admin:

```bash
docker compose exec backend python -m seed.create_admin admin@example.com
```

The coordinates are already saved in `services.csv`. After adding new services to the CSV, fill in their coordinates once with:

```bash
docker compose exec backend python -m seed.geocode
```

Stop everything with `Ctrl+C`, or `docker compose down`. Add `-v` to also wipe the database.

## Demo walkthrough

Run this start to finish before every release and before the P6 demo. It assumes the app is running, the data is seeded and an admin exists (see above). Use a fresh browser window.

1. **Browse and search (US-02 to US-05).** Open http://localhost:5173. Click **Food**: 11 services appear as cards and as markers on the map. Click a marker, then **View details**. Back on the home page, search for `food bank` (11 Food services, with "Showing Food services" above them), then for `zzzz` ("Showing keyword results" and "No results found" with a link to the categories), then press Search with an empty box ("Please type something to search").
2. **Plain-language search and ranking (US-07, US-08).** Search for `food for students tonight`: the page says "Showing Food services for: student" and the Confederation College Student Food Bank is first. Search for `somewhere to sleep tonight`: "Showing Shelter services". On any results page, switch **Sort by** between Best match, Name and Nearest (Nearest needs a location).
3. **Accounts (US-09).** Click **Sign up**, try a 5-character password (rejected), then sign up with 8+ characters: you are logged in and your email shows in the header. Open http://localhost:5173/favourites in a private window: you are sent to **Log in**.
4. **Favourites and preferences (US-11, US-12).** On a details page click **Save**, then open **My favourites** and remove it. On **Preferences**, choose Student, 5 km and Food; log out and back in: the choices are still there.
5. **Admin (US-10, US-15, NFR-07).** Log in as the admin. Under **Admin**: listings older than 6 months are flagged; add a listing and search for it (it appears straight away); edit its hours; delete it. Under **Users**, deactivate the account from step 3, then try to log in with it ("Account is deactivated"), and reactivate it.
6. **API (all stories).** http://localhost:8000/docs lists every endpoint. For example, `GET /api/search/smart?q=I need food tonight&lat=48.3809&lng=-89.2477` returns Food services nearest first with what was understood (US-06, US-07).

7. **Location, recommendations and category suggestion (US-06, US-13, US-14).** On a results page press **Use my location**, or type `500 Donald St E` if location is blocked: every card shows its distance and a blue "You are here" dot appears on the map. Log in as a user who set preferences: the home page shows **Recommended for you** with a reason for each. As the admin, start a new listing, describe a food service and press **Suggest category**: "Suggested Food".

## Running the tests

With the app running in Docker:

```bash
docker compose exec backend pytest --cov=app
docker compose exec frontend npm test
```

The PostGIS tests (`tests/test_postgis.py`) are skipped unless you point them at a database. They use a separate `thunderlink_test` database that they create and rebuild, so your app data is safe:

```bash
docker compose exec -e TEST_DATABASE_URL=postgresql+psycopg://thunderlink:thunderlink@db:5432/thunderlink_test backend pytest
```

CI always runs them.

Without Docker, you need Python 3.12 and Node 20:

```bash
cd backend && pip install -r requirements-dev.txt && pytest
cd frontend && npm install && npm test
```

Backend tests use an in-memory SQLite database, so they don't need PostgreSQL.

## Database changes

The schema is managed by Alembic. Migrations run automatically when the backend container starts. After changing a model in `backend/app/models/`:

```bash
docker compose exec backend alembic revision --autogenerate -m "describe the change"
```

Check the generated file in `backend/alembic/versions/` and commit it with your model change.

---

## How we work

Read [CONTRIBUTING.md](CONTRIBUTING.md) before your first PR. The short version:

1. `git checkout main && git pull`
2. `git checkout -b feature/us-03-search-api`
3. Commit with the story ID: `US-03: add keyword search endpoint`
4. Push and open a PR into `main`. CI must pass and one teammate must approve.

## Project structure

```
backend/                FastAPI REST API
  app/
    main.py             app entry point, mounts the routers
    config.py, db.py    settings and database session
    models/             SQLAlchemy tables (Category, Service)
    schemas/            response shapes returned by the API
    routers/            endpoints: categories, services, search
    crud/               database query functions
    nlp/                plain-language search and ranking (Sprint 2)
  alembic/              database migrations
  seed/                 seed script and services.csv
  tests/                pytest tests
frontend/               React + Vite + Leaflet
  src/
    api/client.js       all calls to the backend
    pages/              Home, Results, Service details
    components/         SearchBar, CategoryList, ServiceCard, ResultsMap
  tests/                Vitest tests
ml/                     classifier training (US-14, later sprint)
docs/                   architecture, API contract, testing plan, backlog, iteration reviews
.github/                CI workflow and PR template
docker-compose.yml      runs db + backend + frontend
```

## Tech stack

Python, FastAPI, SQLAlchemy, Alembic · PostgreSQL with PostGIS · React, Vite, React Router, Leaflet with OpenStreetMap · pytest, Vitest · Docker Compose · GitHub Actions

Planned for later sprints: scikit-learn, sentence-transformers, spaCy (plain-language search, ranking, classification).

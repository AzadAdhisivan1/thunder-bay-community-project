# Testing plan (P2.3)

Owner: Santhosh Sai Allada. Sprint 1 backend API: US-02, US-03, US-04.

## Approach

Backend tests use pytest and FastAPI TestClient with an isolated in-memory SQLite database per test. Requests exercise routing, validation, SQLAlchemy queries and response serialization together. Tests create synthetic services rather than depending on the unfinished seed data. The existing frontend tests use Vitest and React Testing Library. GitHub Actions runs both suites and the frontend build on pull requests; branch protection must be configured separately by the repository maintainer.

A separate local smoke check exercised the running Docker API against PostgreSQL/PostGIS, verifying category listing, filtering, mixed-case phrase search, literal wildcard handling, nullable details, blank-input rejection and deletion followed by 404. Its uniquely named synthetic records were removed after the check. This checks the production database dialect in addition to SQLite; it does not verify real-world listing accuracy or PostGIS spatial queries.

## Story → test traceability

All endpoint tests below are in `backend/tests/test_endpoints.py`.

| Story | Requirement | Test |
|---|---|---|
| US-02 | Only categories with services; no repeated categories | `test_categories_exclude_empty_and_do_not_repeat` |
| US-02 | All services or filter by exact category slug | `test_services_list_all_in_name_order`, `test_services_filter_by_category_slug` |
| US-02 | Unknown/empty category gives an empty list | `test_services_unknown_or_empty_category` |
| US-03 | P1 criterion quoted in the original plan: “food bank” matches name, category or description | `test_food_bank_matches_each_search_field` (three cases) |
| US-03 | No matches returns an empty list | `test_search_no_matches` |
| US-03 | Case-insensitive matching and surrounding whitespace | `test_food_bank_matches_each_search_field` |
| US-03 | Partial phrase matches, unique results, stable order | `test_search_matches_partial_phrase_once_and_orders_results` |
| US-03 | Missing/blank API query returns 422 | `test_search_rejects_missing_or_blank_query` |
| US-03 | Search characters remain literal; SQL-like text is not executed | `test_search_metacharacters_are_literal`, `test_search_no_matches` |
| US-04 | Full details and nullable fields conform to the contract | `test_service_details_preserve_full_contract`, `test_service_nullable_fields_remain_null` |
| US-04 | Missing/removed service returns 404 “Service not found” | `test_missing_service_returns_404`, `test_removed_service_returns_404` |
| US-04 | Invalid id returns 422 | `test_invalid_service_id_returns_422` |
| US-02/03 | Empty database returns empty lists | `test_empty_database_returns_empty_lists` |
| US-01 | Database uniqueness constraint rejects duplicate name/address | Existing `test_models.py::test_same_name_and_address_is_rejected` |

The uniqueness test does **not** demonstrate seed-script idempotency. That test remains with US-01's owner when seeding is implemented. The frontend requirement “empty search box sends no request” remains with Kamakshi; server-side blank-query rejection is covered here. The full P1 document is not in this repository, so traceability uses the criteria recorded in the README, API contract and original testing plan.

## Reproduce

Start Docker Desktop, then run from the repository root:

```bash
docker compose up -d --build
docker compose exec -T backend pytest --cov=app --cov-report=term-missing
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run build
```

Explore the API at http://localhost:8000/docs. Without seeded data, list/search endpoints correctly return `[]`.

## Local results — 2026-10-26

- Backend: **32 passed** (29 endpoint cases plus the 3 existing tests).
- Backend application statement coverage: **97%** (148/152 statements). All CRUD and router statements are covered. Four uncovered statements are the real database session lifecycle, replaced by the isolated test fixture.
- Frontend: **4 passed** across 2 files.
- Frontend production build: **passed**.
- Live PostgreSQL-backed API smoke check: **passed**, including removal of demonstration records.
- Non-blocking warnings: upstream Starlette/AnyIO deprecation and React Router v7 future flags.

These are local results, not claimed CI results. The PR's GitHub Actions checks provide the CI result. Real service data, seed idempotency and frontend interaction acceptance tests remain outside this backend change.

## US-10 — admin listings and stale review (Santhosh, 2026-11-30)

On `feature/us-10-admin-listings`, stacked on Kamakshi's account-pages PR so the UI uses her AuthContext and RequireAuth. No teammate feature is reimplemented. Dhara's category suggestion endpoint is a pending integration dependency: the form calls its documented contract; mocked tests cover suggestions, manual override, and unavailable/low-confidence responses.

| Acceptance criterion | Verification |
|---|---|
| Every listing/category admin route denies visitors and normal users | `test_admin_listings.py::test_every_admin_listing_route_protected` (10 cases) |
| Add appears immediately in keyword search; chosen category wins | `test_add_appears_in_search_and_uses_chosen_category` |
| Edit hours/category and refresh review timestamp | `test_edit_refreshes_hours_timestamp_and_category` |
| Older than six calendar months is stale; stale first | `test_stale_six_calendar_months_and_order`, `test_calendar_cutoff_clamps_month_end_and_handles_boundary` |
| Delete removes favourites | `test_delete_removes_favourites_and_search_result` |
| Duplicate 409, unknown category/invalid input 422, missing 404 | Remaining cases in `test_admin_listings.py` |
| Real PostgreSQL timezone, geography update and cascade | `test_postgis.py::test_admin_edit_and_delete_on_postgres` |
| Add/edit/delete UI, cancel/confirm, failures, role guard and suggestion override/races | `frontend/tests/AdminListings.test.jsx` |
| Admin client token and request contracts | `frontend/tests/admin-client.test.js` |

Local results: **223 backend tests passed** with the real PostGIS test database and **99% app coverage**; **78 frontend tests passed**, production build passed. One existing Auth test intentionally now expects the real Manage listings heading instead of the former Admin placeholder. Browser verification is recorded in the PR. These totals are for this PR's dependency stack, not the whole P4 report.

## US-07 — plain-language search (Santhosh, 2026-11-30)

Implementation is on `feature/us-07-smart-search`, stacked on Kamakshi's US-08 ranking PR; this is not a claim of merge into `main`. The integration uses her existing signature `rank(services, keywords, user_type=None, distances=None)` without changing her ranking implementation or results-page UI.

| Acceptance criterion | Verification |
|---|---|
| Rule-based categories, stop words and user-type hints | `test_smart_search.py::test_parser` (14 cases) |
| Student food requests prioritize student eligibility; sleep tonight finds Shelter | `test_student_food_and_explanation`, `test_sleep_maps_to_shelter` |
| Nonsense/empty interpretation uses original keyword query | `test_nonsense_falls_back_to_original_keyword_query`, `test_stopwords_still_fall_back_to_keyword_matches` |
| Parser/ranker exceptions never re-enter ranking in fallback | `test_nlp_exception_uses_keyword_order_once` (both failure paths, with distances) |
| Blank query and invalid sort/location return 422 | `test_blank_queries`, `test_invalid_search_params` |
| Sort, radius, signed-in history and saved-distance override | `test_sort_and_radius`, `test_saved_distance_explicit_override_and_history` |
| Real PostGIS smart-search radius and distance | `test_postgis.py::test_smart_search_with_postgis_location` |

Local full-suite result on this dependency stack: **244 backend tests passed**, **99% app statement coverage**; **58 frontend tests passed**, production build passed. Counts include the existing US-08 dependency tests. Existing Starlette and React Router deprecation/future warnings remain.

Run the real database suite (uses a separate, disposable `thunderlink_test` database):

```bash
docker compose exec -T -e TEST_DATABASE_URL=postgresql+psycopg://thunderlink:thunderlink@db:5432/thunderlink_test backend pytest --cov=app --cov-report=term-missing
docker compose exec -T frontend npm test
docker compose exec -T frontend npm run build
```

Use only the disposable `thunderlink_test` database for TEST_DATABASE_URL: fixtures rebuild it. Do not point tests at application data. `/api/admin/categories` is an additive, admin-only API documented in docs/api.md; the public category contract is unchanged.

US-10 browser verification: Chromium at 1280 px and 360 px, against the real local PostgreSQL API with uniquely named synthetic records. Verified visitor redirect, normal-user rejection, admin login, stale flag, edit, create, suggestion-unavailable/manual-category path, cancel and confirmed delete. Fixed explicit textarea label associations and mobile table-caption sizing after visual inspection. No page errors or horizontal overflow. Browser fixtures are removed after the combined verification.

## US-15 — admin user status (Santhosh, 2026-11-30)

On `feature/us-15-admin-users`, stacked on the US-10 admin-router/pages PR. Only account listing and status management are added; authentication and account creation remain Azad/Kamakshi's implementation.

| Acceptance criterion | Verification |
|---|---|
| Both admin user routes require admin role (401/403) | `test_admin_users.py::test_every_user_admin_route_protected` |
| Newest-first user list never exposes hashes | `test_lists_users_newest_first_without_passwords` |
| Deactivation blocks login and existing tokens; reactivation needs a fresh login | `test_deactivation_ends_every_session_and_reactivation_requires_new_login` |
| Cannot deactivate yourself; session remains valid | `test_self_deactivation_blocked_without_losing_session` |
| Unknown user 404, strict boolean body 422, no role changes | `test_unknown_user`, `test_strict_status_body` |
| Confirmation/cancel, deactivate/reactivate, self guard, API errors | `frontend/tests/AdminUsers.test.jsx` |
| Client sends only status with authentication | `admin-client.test.js` |

Local full-suite result on this stack: **236 backend tests passed**, real PostGIS included, **99% app coverage**; **83 frontend tests passed**, production build passed. Chromium browser verification confirmed admin user status changes, actual login rejection while inactive and successful login after reactivation. Mobile users page at 360 px has no horizontal overflow; screenshots inspected. The admin's own account has no deactivate button. Temporary demonstration accounts are removed after verification. CI results are separate and shown on the PR.

The fixtures rebuild only the test database. Never point `TEST_DATABASE_URL` at the application's database. Browser verification and CI status are recorded in the PR. The search UI remains Kamakshi's separate US-07 UI responsibility.

## US-07 — plain-language search UI (Kamakshi, 2026-12-01)

On `feature/us-07-results-ui`. Typed searches on the results page call `smartSearch(query)` (`GET /api/search/smart`); category browsing is unchanged.

| Acceptance criterion | Verification |
|---|---|
| Client calls `/api/search/smart` with location, non-default sort and the log-in token | `frontend/tests/client.test.js` (US-07 block) |
| Results page says what was understood, e.g. "Showing Food services for: student" | `ResultsPage.test.jsx`: `says which category and user type…`, `describeSearch` tests |
| `fallback: true` shows "Showing keyword results" | `says "Showing keyword results" when the server fell back` |
| If smart search fails, the page still answers with keyword search (NFR-04) | `falls back to keyword search when plain-language search fails`, `shows the error message when both searches fail` |
| Ranked order kept for Best match; Sort by still works | `shows the ranked results in the order the server sent them`, `SortControl.test.jsx` |

Local result: **128 frontend tests passed**, production build passed. Browser check against the real API at desktop width and 360 px: "food for students tonight", "somewhere to sleep tonight for seniors" (with Sort by Name) and a nonsense query (keyword fallback); no sideways scrolling.

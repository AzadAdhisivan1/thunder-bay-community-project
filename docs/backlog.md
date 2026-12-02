# Product backlog (P2.5 → P5)

Owner: Dhara. **Status follows the repository**: a story is Done only when every part of it is merged into `main` with tests. Status values: To Do, In Progress, Done, Moved, Cut.

Last updated: December 1, 2026 (after PR #19).

| Order | ID | Story | Priority | Points | Sprint | Owner | Status | Evidence on `main` |
|---|---|---|---|---|---|---|---|---|
| 1 | US-01 | Load initial service data | Blocker | 5 | 1 | Dhara, Azad | Done | 50 listings, 10 categories; idempotent seed (PRs #5, #6) |
| 2 | US-02 | Browse services by category | Blocker | 3 | 1 | Santhosh (API), Kamakshi (UI) | Done | PRs #3, #8 |
| 3 | US-03 | Keyword search | Blocker | 3 | 1 | Santhosh (API), Kamakshi (UI) | Done | PRs #3, #8 |
| 4 | US-04 | View service details | Critical | 2 | 1 | Santhosh (API), Kamakshi (UI) | Done | PRs #3, #8 |
| 5 | US-05 | See results on a map | Critical | 5 | 1 | Dhara | Done | Leaflet + OpenStreetMap (PR #5) |
| 6 | US-06 | Use my location for distance | Critical | 5 | 2 | Azad (API), Dhara (UI) | Done | API: PostGIS distances, nearest first, radius (PR #9). UI: Use my location, typed-address fallback via `/api/geocode`, distances on cards and details, You are here marker (branch `feature/us-06-13-14-location-recs-suggest`) |
| 7 | US-07 | Plain language search | Critical | 8 | 2 | Santhosh (API), Kamakshi (UI) | In Progress | `/api/search/smart` with keyword fallback (PR #15). Left: results page calls it and shows what was understood |
| 8 | US-08 | Ranked results | Major | 8 | 2 | Kamakshi | Done | `rank()` and Sort by (PR #13) |
| 9 | US-09 | Register and log in | Major | 5 | 3 | Azad (API), Kamakshi (UI) | Done | PRs #10, #11 |
| 10 | US-10 | Admin manages listings | Major | 5 | 3 | Santhosh | Done | Admin API and pages, stale flag (PR #16) |
| 11 | US-12 | Set preferences | Minor | 3 | 3 | Azad (API), Kamakshi (UI) | Done | PRs #10, #18 |
| 12 | US-11 | Save favourites | Minor | 3 | 3 | Azad (API), Kamakshi (UI) | Done | PRs #10, #18 |
| 13 | US-13 | Personalized recommendations | Minor | 8 | 3 | Dhara | Done | `/api/me/recommendations` from preferences, searches and favourites, never repeats a saved service, popular services for new users; Recommended for you on the home page (same branch) |
| 14 | US-14 | ML category suggestion | Minor | 8 | 3 | Dhara | Done | Naive Bayes `suggest-category`, admin's choice is saved; 86% held-out accuracy, target 75% (`ml/evaluate_classifier.py`, same branch) |
| 15 | US-15 | Admin manages users | Trivial | 2 | 3 | Santhosh | Done | Deactivate/reactivate ends sessions (PR #17) |

**Total 73 points. Done on `main`: 44 (60%).** In progress: US-06, US-07 (13 points, backend parts merged). To Do: US-13, US-14 (16 points).

Not user stories, still open: hosted deployment; requiring one approval on `main` (owner setting); Safari and Firefox checks (NFR-06); phone-only entries for shelters with confidential addresses.

## Changes since P1

- **Jest → Vitest for frontend tests.** Vitest runs with Vite without extra configuration and uses the same test syntax as Jest.
- **Data source for US-01.** Services come from the 211 Ontario North directory (northwesthealthline.ca, run by the Lakehead Social Planning Council) and the City of Thunder Bay website, checked in October 2026.
- **Ten categories instead of five.** Food, Shelter, Health, Mental Health, Employment, Legal, Library, Community, Newcomers, Recycling: many Thunder Bay services didn't fit the original five.
- **Geocoding is a one-off step, not part of seeding.** Nominatim allows 1 request per second, so coordinates are stored in the CSV. 12 inexact matches were corrected by hand.
- **Confidential locations left out.** Women's shelters such as Faye Peterson House and Beendigen keep their addresses private, so they are not on the map.
- **No ML libraries.** P0 planned scikit-learn, sentence-transformers and spaCy; the parser (US-07) and ranking (US-08) are plain-Python rules, which are explainable and keep the image small.
- **Status correction.** P3 and P4 reported stories as done before their code was merged. This file now follows `main` only.

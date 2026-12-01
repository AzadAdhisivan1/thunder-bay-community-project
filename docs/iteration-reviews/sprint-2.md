# Sprint 2 review (P3)

Sprint 2: October 28 to November 7, 2026.

## 1. What we planned

US-06 (location and distance), US-07 (plain-language search) and US-08 (ranked results): 21 points, from 25% to 53% of the backlog.

## 2. What was completed and what's left

| Story | Status at end of sprint | Notes |
|---|---|---|
| US-06 | Backend done | PostGIS generated `location` column with a GiST index; `lat`/`lng`/`max_km` on the service endpoints; `distance_km`, nearest first (PR #9). UI not started |
| US-07 | Not started | Assigned with acceptance criteria in the README |
| US-08 | Not started | Depended on US-06 and US-07 |

Tests grew from 92 to 144, including 8 PostGIS tests that run against a real database in CI.

## 3. Difficulties

- Technical: the Windows development environment (WSL, Docker Desktop) needed a Windows repair before containers could run. Alembic's autogenerate would have dropped the PostGIS image's own tables; found while adding migration 0002 and fixed.
- Collaboration: US-07 and US-08 both touched the results page and US-08 depended on both other stories, so work waited instead of running in parallel. The P3 report marked US-07 and US-08 "In progress" before any code existed.

## 4. Changes for Sprint 3

- Write the API contract for every remaining endpoint before coding (`docs/api.md`), so dependent stories can start together.
- Status follows the repository, not the assignment.
- Open a draft PR within three days of starting a story.

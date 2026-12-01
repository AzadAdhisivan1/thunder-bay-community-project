# Sprint 1 review (P2.6)

Sprint 1: October 2026, ending with PR #8 on October 27.

## 1. What we planned

US-01 to US-05 (18 points) plus project setup: a site that runs with one command, real Thunder Bay data, category browsing, keyword search, a map and a details page, with CI on every pull request.

## 2. What was completed and what's left

| Story | Status | Notes |
|---|---|---|
| Setup | Done | Docker Compose (PostgreSQL/PostGIS, FastAPI, React/Vite), GitHub Actions CI, PR template (PRs #1, #2) |
| US-01 | Done | 50 checked listings in 10 categories; idempotent seed script (PRs #5, #6) |
| US-02 | Done | Categories API and home page list (PRs #3, #8) |
| US-03 | Done | Case-insensitive keyword search, empty input blocked, "No results found" (PRs #3, #8) |
| US-04 | Done | Details page, "Not available" for missing fields, "Service not found" (PRs #3, #8) |
| US-05 | Done | Leaflet map, one marker per result with a details link (PR #5) |

All 18 planned points delivered; 92 automated tests passing.

## 3. Difficulties

- Technical: CI failed after the first merge because the frontend lockfile was generated in an Alpine container (fixed in PR #2). Map markers showed as broken images under Vite; unit tests replace Leaflet, so only a browser check found it. Nominatim had no exact match for 12 of 50 addresses; corrected by hand.
- Collaboration: some early commits were credited to the wrong GitHub accounts, and the first PRs were merged without a recorded approval.

## 4. Changes for Sprint 2

- Require an approval and green CI before merging; each member commits from one account.
- Start US-06 with the PostGIS location column.

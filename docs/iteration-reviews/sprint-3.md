# Sprint 3 review (P4 → P5)

Sprint 3: November 8 to December 2, 2026 (PRs #10 to #23).

## 1. What we planned

Finish Sprint 2 (US-06 UI, US-07, US-08) and deliver US-09 to US-15, so the final release covers every P1 story.

## 2. What was completed and what's left

| Story | Status on `main` | PR |
|---|---|---|
| US-07 | Done: `/api/search/smart`, parser, keyword fallback; results page shows what was understood ("Showing Food services for: student") | #15, #20 |
| US-08 | Done: `rank()` plus Sort by Best match / Nearest / Name | #13 |
| US-09 | Done: bcrypt passwords, 24 h signed tokens, logout ends every session; log in / sign up pages | #10, #11 |
| US-10 | Done: admin listings API and pages, stale flag after 6 months (NFR-07) | #16 |
| US-11, US-12 | Done: favourites and preferences API and pages | #10, #18 |
| US-15 | Done: deactivate / reactivate users, sessions end at once | #17 |
| US-06 | Done: distance API (Sprint 2); Use my location, typed-address fallback, distances on cards and details, You are here marker | #9, #23 |
| US-13 | Done: recommendations from preferences, searches and favourites, with a reason for each | #23 |
| US-14 | Done: Naive Bayes category suggestion, 86% held-out accuracy (target 75%) | #23 |

Done on `main`: 73 of 73 points (100%). Tests: 318 backend (including PostGIS) and 144 frontend, all passing.

## 3. Difficulties

- Technical:
  - Six PRs were built in parallel and conflicted in `App.jsx`, the PostGIS tests and the testing plan; resolved by keeping both sides and re-running every suite on the combined code.
  - One frontend test failed only when all files ran in parallel. Giving async checks 3 seconds (PR #19) helped, but the real cause was the test clicking Save while the button was still disabled; it now waits until the button is enabled (PR #23).
  - Docker Desktop on Windows repeatedly failed to start because of a stale socket file.
- Collaboration:
  - PR #12 targeted a teammate's branch instead of `main`, so its pages never reached `main` when merged; re-opened against `main` as PR #18.
  - The P4 report described all 15 stories as done before the code was merged.

## 4. Lessons and changes

- PRs always target `main`; stacked work is merged in order, not into each other's branches.
- A story is reported Done only when it is merged with tests (this backlog now follows that rule).
- Agreeing the API contract first let the account, admin and ranking work proceed in parallel.
- Running the whole app in a browser, and the full test suite on combined branches, finds problems that per-PR CI misses.

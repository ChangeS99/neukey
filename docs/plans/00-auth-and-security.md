# Phase 0: auth middleware and security

Status: built, waiting for owner browser check. Depends on: nothing.

## Where we are
`createAuthGuard` (`backend/src/shared/middleware/auth-guard.ts`) already requires `Authorization: Bearer`, verifies the JWT and sets `userId`. It is applied to subjects, key-points, notes and tutor; `/auth/*` is public except `/auth/me`. Gaps below are hardening, not a missing guard.

## Backend
- [x] **Ownership audit.** Read every service/repo method in key-points, notes, tutor; confirm each fetch goes through `findForUser`-style scoping by `userId` (no id-only lookups). Write findings as a note at the bottom of this file; fix any gap.
- [x] **Rate limiting** middleware (in-memory, per IP + per email) on `POST /auth/login`, `/register`, `/refresh`. Return 429 via a new `TooManyRequestsError` (add 429 to `ErrorStatus`) with `Retry-After`.
- [x] **Security headers**: `hono/secure-headers` globally.
- [x] **Body size limit**: `hono/body-limit` (e.g. 1 MB; notes route 2 MB) returning a 413 `HttpError`.
- [x] **CORS from env**: allowed origins read from config (`config/`), not hard-coded.
- [x] **Logout everywhere**: `POST /auth/logout-all` revokes all refresh-token families for the user.
- [x] **Change password** `POST /auth/change-password` (current + new), revokes other sessions.
- [x] Password rules: keep min 8; reject passwords equal to the email.

## Frontend
- [x] **Session bootstrap**: on load with a stored session call `GET /auth/me` (through `authApi.me`, add it); on 401 after refresh failure clear the session. Show nothing flashy while checking.
- [x] **Proactive refresh**: use `expiresIn` to refresh shortly before expiry in addition to the 401 retry (keep the single-flight guard).
- [x] Handle 429 in `AuthForm` with the server message.
- [x] Settings entry in the header menu: change password, sign out everywhere.

## Needs your input
- [ ] Is email verification / password reset needed now? (default: later, not in this phase)
- [ ] Rate-limit store: in-memory is fine for one process. Say if you plan several instances (then Redis).

## Done condition
Backend and app typecheck clean; curl checks for 429 and 413 listed in the PR notes; owner confirms login/logout in the browser.

## Audit notes (phase 0, done by Sonnet)
- subjects: every repo method filters by `userId`. OK.
- key-points: repo `update/delete` take only the id, but the service always calls `findForUser` (joins subjects by `userId`) first; `listBySubject` is gated by `requireSubject`. OK. Parent/cycle checks already exist in `KeyPointsService.update` (so phase 2's cycle check is mostly done; only sibling renumbering and the descendant count remain).
- notes: all queries filter by `userId`; create is gated by `requireKeyPoint`. OK.
- tutor: threads filtered by `userId`; `listMessages`/`start` go through `requireThread`/`keyPoints.get` first. OK.
- CORS already reads `CORS_ORIGIN` (comma-separated) from env.
- No ownership gaps found.

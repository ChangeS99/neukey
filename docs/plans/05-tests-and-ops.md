# Phase 5: tests and operations

Status: **PAUSED by the owner.** Do not start, and do not ask about its input items until it is resumed.

(Original intent: add tests for each phase's service as it lands.)

## Backend tests (`bun test`, fake repositories, no database)
- [ ] Test harness: in-memory fakes implementing each repository interface under `src/test/fakes/`.
- [ ] auth.service: register duplicate email, wrong password, refresh rotation, reuse detection revokes the family, expired token.
- [ ] subjects / key-points / notes services: not found for other users' ids, note `version_conflict`, key-point cycle rejection.
- [ ] error-handler: HttpError, ZodError, Postgres 23505 and 23503, unknown error returns generic 500 with request id.
- [ ] auth-guard: missing header, bad token, valid token sets `userId`.
- [ ] response helpers: `ok` and `created` shapes.

## Frontend tests
- [ ] Vitest for pure code: `lib/domain/tree.ts`, `graph-layout.ts`, `readSse`, `unwrap`.
- [ ] Optional later: Playwright smoke test (register, create subject, add key point). Owner runs it.

## Ops
- [ ] `.env.example` for backend (DB URL on port 5433, JWT secrets, CORS origins, LLM key) and frontend.
- [ ] Seed script for a demo user and subject (dev only).
- [ ] CI workflow: install, typecheck, test for both projects.
- [ ] README: how to run db, migrate, backend, app. Update `docs/architecture.md`.
- [ ] Remove the remaining `lib/mock` leftovers if any, and dead mock fields.

## Needs your input
- [ ] CI provider (GitHub Actions assumed).
- [ ] Deployment target, if any, to shape the env and build steps.

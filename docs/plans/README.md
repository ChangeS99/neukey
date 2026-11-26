# Neukey: end-to-end plan

Source of truth for what is left between backend and frontend. Each phase is its own file with a checklist. **Tick boxes as work lands; never rely on conversation memory.**

## How the work is run

- **Sonnet 5.5 (main session)** plans, writes the task briefs, reviews every diff, runs typechecks, and ticks boxes.
- **Haiku subagents** do the coding for one task at a time. The brief must name the files, the exact behaviour, the conventions to follow (below) and the done condition (typecheck clean).
- A task is only ticked `[x]` after Sonnet has read the diff and run `bun run typecheck` (backend) and/or `npx tsc --noEmit` (app). Add a one-line note under the task if something differs from the plan.
- **No dev servers are started by Claude.** The owner runs the app; when a browser check is needed, the plan item says "needs owner check" and Claude asks.
- Only ask the owner when a phase file lists an item under **Needs your input**.

## Conventions every brief must repeat

Backend (`/home/luyang/projects/neukey/backend`):
- Layers: router -> controller -> service -> repository interface -> `Drizzle*Repository`. Files per module: `.schema .dto .repository .drizzle-repository .service .controller .router`. No base repository class.
- Controllers parse input with `uuidParam` / `jsonBody` and return through `ok()` / `created()` (`shared/http/response.ts`). Response is `{ data, message?, meta? }`.
- Throw `HttpError` subclasses (`shared/errors`); services and repositories do not try/catch unless there is real logic on failure.
- Every query is scoped to the authenticated `userId`. New routes go under `api.use("*", authGuard)`.
- Register new classes in the Awilix container (`container/cradle.ts`) and mount the router in `app.ts`.
- Schema changes: edit `*.schema.ts`, then `bunx drizzle-kit generate` (owner applies the migration).

Frontend (`/home/luyang/projects/neukey/app`):
- Request functions and response types live in `lib/api/<entity>.ts` and go through `unwrap`. Hooks (`features/<x>/hooks`) call those; components never build URLs.
- TanStack Query for server state, Zustand only for UI/session state. Errors surface via `errorMessage(err, fallback)` and `toast.error`.
- Update `docs/architecture.md` when a phase changes structure.
- **Component layout** (owner decision): every feature module splits UI by kind:
  ```
  features/<module>/components/
    forms/    one file per form (CreateSubjectForm, RenameSubjectForm, KeyPointForm, ...)
    dialog/   one file per dialog (DeleteSubjectDialog, MoveKeyPointDialog, ...)
    <view components>   cards, lists, panels stay at the top level of components/
  ```
  Forms are self-contained (own state, validation, submit through a hook, `onDone`/`onCancel` props) and are reusable both inline and inside a dialog. A dialog only provides the shell (title, open state, confirm/cancel) and renders a form or confirmation text. Dialogs use the shared `components/Modal.tsx` (a thin shell on shadcn `components/ui/dialog`; `alert-dialog` is installed too for delete confirms). Feature code never imports another feature's `forms/` or `dialog/`; shared pieces go to `components/`.

## Paused (do not start, do not ask about)
- LLM implementation: per-user provider/key settings.
- Phase 5 (tests and ops) entirely.

## Phases (do in this order)

| # | File | Goal | Status |
|---|------|------|--------|
| 0 | [00-auth-and-security.md](00-auth-and-security.md) | Auth middleware hardening, session bootstrap, rate limits | built, needs browser check |
| 1 | [01-subjects.md](01-subjects.md) | Rename and delete subjects; emoji and colour per subject | built, needs migration 0002 + browser check |
| 2 | [02-key-points.md](02-key-points.md) | Edit, move, reorder, delete key points | built, needs browser check |
| 3 | [03-sources-links.md](03-sources-links.md) | New backend module plus the Sources and Links tabs | built, needs migration + browser check |
| 4 | [04-notes-tutor-polish.md](04-notes-tutor-polish.md) | Notes gaps, pagination (LLM work paused) | notes built, needs browser check; tutor and pagination paused |
| 5 | [05-tests-and-ops.md](05-tests-and-ops.md) | Backend tests, CI, env, seed | **paused** (owner decision) |
| 6 | [06-ai-tutor.md](06-ai-tutor.md) | AI tutor on River: client, notes only when attached, usage, tutor features | built, typecheck clean; incl. web search (TinyFish); needs migrations 0002-0005, `RIVER_API_KEY`, `TINYFISH_API_KEY` and a browser check |
| 7 | [07-generation-and-teaching.md](07-generation-and-teaching.md) | LLM key point generation; teaching sessions replace the tutor chat | planned, in progress |

## Already done (do not redo)

- Backend modules: auth (JWT + rotating refresh tokens), subjects, key-points, notes (optimistic `version`), tutor (SSE, per-KP threads).
- `authGuard` middleware protects every `/api` route except `/api/auth/*`.
- Global error handler, request id, response envelope.
- Frontend wired to all of the above: auth gate, subjects home, graph, notes editor with queued saves, tutor chat, `lib/api/` per entity.

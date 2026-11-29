# Neukey: Architecture and Folder Structure

## Stack
- Vike + React 19 + Hono + Tailwind + shadcn/ui (in `app/`)
- Server data: TanStack Query + `ky`
- Client/UI state: Zustand
- Toasts: sonner (`<Toaster />` in `pages/+Layout.tsx`)
- Notes editor: Tiptap (MIT core: `@tiptap/react`, `starter-kit`, `extension-image`, `extension-list`, `extensions`); no paid Tiptap extensions. Code blocks use `extension-code-block-lowlight` + `lowlight` (bash, sql, ts/js, python, json), maths uses `extension-mathematics` + `katex` (all MIT)
- Backend: separate Bun + TypeScript project in `backend/` (Hono, Awilix, Drizzle, Postgres); see "Backend" below

## Routes (Vike filesystem routing)

| Route | Page | Purpose |
|---|---|---|
| `/` | `pages/index` | Subjects list: create, open and delete subjects |
| `/subjects/@subjectId` | `pages/subjects/@subjectId` | Workspace main tab: the zoomable key-point graph |
| `/subjects/@subjectId/kp/@kpId/@section` | `pages/subjects/@subjectId/kp/@kpId/@section` | A key point's tab; `@section` is `notes`, `sources` or `links` |
| `*` | `pages/_error` | Error page |

The selected KP and expanded state can later go in the URL (`?kp=<id>`) so views are linkable.

## Folder structure

```
neukey/
  docs/                  Project docs (this folder)
  backend/               API server (own package.json); see "Backend"
  app/
    pages/               Routes only: thin, compose features
      index/             Subjects list
      subjects/@subjectId/  Subject workspace
      _error/
    features/            Feature code, grouped by domain
      subjects/
        components/
          home/          Page-specific: only used by pages/index
          SubjectCard.tsx  Common: reusable across pages
        hooks/           TanStack Query hooks (use-subjects.ts, ...)
        utility/         Pure helpers, constants, query keys
      tree/              Key-point graph, zoom/pan viewport, same layout
        components/      KeyPointGraph, KeyPointBox, ZoomViewport, NodeMenu, workspace/ (SubjectWorkspace, WorkspaceTabs)
        hooks/           use-key-points, use-graph-layout, use-tweened-positions
        utility/         expansion defaults, zoom thresholds, query keys
      kp-details/        KpDetailsView: a key point's notes, sources and links (shown in its tab)
      tutor/             Per-key-point AI tutor: TutorPanel, use-tutor-chat (threads, messages, SSE streaming), sse parser
      notes/             Tiptap notes: NotesPanel (list), NoteEditor, EditorToolbar, use-notes (API hooks), derive-title
      auth/              AuthForm (sign in / create account), shown by pages/+Layout.tsx when there is no session
    components/          Shared UI across features (shadcn in components/ui)
    lib/
      api/               ky client plus per-entity request functions and response types
      domain/            UI types derived from the API types, and tree helpers (no React, no DOM)
      stores/            Zustand stores (UI state)
      api.ts             Shared ky instance
      utils.ts
```

### Feature folder convention

Every feature uses the same three folders:

- `components/`: React components. Anything used by one page only goes in a folder named after that page (`components/home/`). Anything reused by several pages stays directly in `components/`. Move a component up when a second page needs it.
- `hooks/`: one hook per file, named `use-*.ts`. Data hooks use `useSuspenseQuery` and are called inside `withFallback()` (see below).
- `utility/`: pure functions, constants and query-key factories with no React.

Import across folders with the `@/` alias (`@/lib/...`, `@/features/...`). Use relative imports only inside the same feature.

### Server-side data fetching

`vike-react-query` fetches on the server and streams results into the first HTML, which avoids an empty first render. Data hooks must use `useSuspenseQuery`, and the component that calls them is wrapped in `withFallback()`. A plain `useQuery` brings the empty first render back.

## Cross-platform note
Web and React Native will share logic, so keep these free of DOM and React-DOM imports:
- `lib/domain/` (types, tree utilities)
- `lib/stores/` (Zustand works on both)
- query hooks and the `ky` client

### Tree logic

`lib/domain/tree.ts` holds the pure functions: `buildTree` (adjacency list to nested nodes, tolerant of orphans and cycles), `flattenVisible`, `getAncestorIds`, `getBranchIds`, `countDescendants`. Expansion state lives in `lib/stores/tree.ts` as `id -> boolean` overrides; a missing entry falls back to the depth default (the subject root is open, everything else closed). The subject page accepts `?kp=<id>` to select a key point and expand its ancestors.

### Graph

The subject is drawn as a left-to-right graph: a virtual subject box at depth 0 and key points expanding out to the right. `lib/domain/graph-layout.ts` (pure) computes a tidy layout: one column per depth, each expanded parent centred on its visible children. `use-graph-animation` eases every box toward its target in a rAF loop that writes `transform`, `opacity` and connector paths straight to the DOM (no React render per frame; React re-renders only when the set of boxes changes). New boxes grow out of their parent; removed ones slide back into the nearest visible ancestor, fade and are dropped. Boxes and connectors share the same animated coordinates so they never drift apart. Box data (title, description, counts) is built once per subject from the key-point list.

### Zoom and pan

`ZoomViewport` wraps the graph in `react-zoom-pan-pinch` (scale 0.3 to 2). Drag pans; Ctrl/Cmd + wheel, pinch or the +/-/fit buttons zoom. Below 70% zoom, boxes drop to title only (`utility/semantic-zoom.ts`). The derived `compact` flag lives in `lib/stores/viewport.ts`, not the raw scale, so boxes re-render only when the threshold is crossed.

### Tabs and routes

Every tab is a real route, so tabs are linkable, reloadable and work with back/forward. `pages/subjects/@subjectId/+Layout.tsx` renders the workspace shell (header, tab bar, graph) and Vike keeps it mounted while navigating between the graph route and key-point routes, so pan, zoom and expansion survive; the graph is hidden, not unmounted, while a key point is open. The key-point page renders inside the layout. `lib/stores/tabs.ts` only remembers which key-point tabs are open and each one's last section; the URL decides which is active. A box's menu (⋯, right click or the ContextMenu key) navigates to `/kp/<id>/notes|sources|links`. There is no bottom or side details panel.

The subject itself has a tab too (kpId `subject`, label "About <Subject>") with its own notes, sources and links.

Platform-specific rendering (the viewport gestures, tree rows) stays inside `features/*/components`. If native work starts, extract the shared parts into a workspace package.

### Notes

Notes are rich text edited with Tiptap. The stored value is the editor's JSON document (`editor.getJSON()`), never HTML, so it is the single source of truth and can be rendered or exported to Markdown later. Notes live in the API (`features/notes/hooks/use-notes.ts`, TanStack Query); saves for one note are queued so each sends the `version` returned by the previous one, and a 409 refetches and toasts. `NoteEditor` autosaves the JSON after a 400 ms pause and flushes on leaving the note. The note title is the first line of text (`derive-title.ts`). Box and chip note counts come from the key-point list (`noteCount`), refreshed after note changes. Maths is stored as LaTeX in the JSON (inline `$x^2$`, block `$$…$$`, click a formula to edit). The editor schema lives in `features/notes/utility/extensions.ts` and `NoteEditor` is lazy-loaded so Tiptap, highlight.js and KaTeX stay out of the main bundle. Links, images and formulas are entered in an inline panel under the toolbar (`EditPanel`, opened through `openPanel`), not `window.prompt`; maths gets a live KaTeX preview and invalid LaTeX can't be inserted. A link with no selection inserts its URL as linked text. Text alignment (left, centre, right, justify) uses `@tiptap/extension-text-align` on headings and paragraphs; the toolbar disables it while an image is selected. Images are inserted by URL only (uploads need object storage and signed URLs); they are block-level, resizable by their corner handles (Tiptap's `resize` option, size persisted in the JSON) and have an `align` attribute (left, centre, right) set from the toolbar and applied with CSS `:has(img[data-align])` on the resize container. Planned table: `notes(id, kp_id, content jsonb, content_text, version, schema_version, updated_at)` with version-based optimistic concurrency. React Native will reuse the editor in a webview with the same JSON.

### Tutor

Each key point has a Tutor tab (`/kp/<id>/tutor`); there is no global tutor. Threads and messages come from the API (`chat_threads`, `chat_messages`; messages hold typed parts so tool calls can be added later). `use-tutor-chat` POSTs to `/key-points/:id/tutor` and reads the SSE stream (`utility/sse.ts`), showing the in-flight reply as local `pending` state, then refetches the saved messages. Replies render through `ChatMarkdown` (react-markdown with GFM, `$…$` maths via KaTeX and highlighted code; raw HTML is not rendered, and it is lazy-loaded). The API key stays server-side; the server saves messages when the stream ends. The Tutor panel has a thread dropdown, a combined Attach picker (notes, sources, links), a Search the web toggle, a status line while it works, and a citations line under questions. The subject-root tab has no notes or tutor yet.

Key point page: breadcrumb of ancestors, a meta line, and full-width tabs (Notes, Sources, Links, Tutor) with count badges. Notes are a card grid with a two-line preview and a search box that queries `?q=` for this key point (the subject-wide search stays in the header). Empty states share `components/EmptyState.tsx`.

## Frontend and API wiring

- `lib/api/config.ts` reads `VITE_API_URL` (default `http://localhost:4000`), so the browser calls the backend directly via CORS (`CORS_ORIGIN` in `backend/.env`).
- `pages/+config.ts` sets `ssr: false`: data needs the user's token, which lives in the browser (`lib/stores/session.ts`, localStorage), so the server can't prefetch it.
- `lib/api/` holds everything that talks to the backend, one file per entity (`auth`, `subjects`, `key-points`, `notes`, `tutor`), each with its response types (`ApiSubjectSummary`, `ApiKeyPoint`, `Note`, `ChatThread`, ...) and a small object of request functions (`subjectsApi.list()`, `notesApi.save(...)`). Hooks call those and never build URLs. `envelope.ts` has `ApiResponse`, `unwrap` and `errorMessage`; `index.ts` re-exports all. `client.ts` is the ky client: it adds the Bearer token, and on a 401 refreshes once (shared by concurrent requests) and replays the request; a failed refresh signs the user out. `pages/+Layout.tsx` shows `AuthForm` without a session and clears the query cache when the user changes. Auth extras: `account.ts` (`accountApi.me/logoutAll/changePassword`), session has `expiresAt` for proactive refresh, `useSessionBootstrap` validates a stored session via `/auth/me` once per load, and `components/Modal.tsx` is the shared dialog shell on shadcn `ui/dialog`.
- Subjects list returns summaries (key point and note counts, top topics); `GET /key-points/recent` feeds "Recently edited" and the resume card.

## Backend

`backend/` is its own project: Bun, TypeScript, Hono, Awilix (DI), Drizzle ORM, Postgres (`docker compose up -d`, host port 5433). Setup: copy `.env.example` to `.env`, then `bun install`, `bun run db:generate`, `bun run db:migrate`, `bun run dev` (port 4000, API under `/api`).

```
backend/src/
  config/env.ts        zod-validated environment
  database/            postgres-js client, schema.ts re-exporting every module's tables
  container/           cradle.ts (typed registrations) and container.ts (Awilix wiring)
  shared/              errors, middleware (auth guard, error handler), http helpers (params, SSE)
  modules/<name>/      <name>.schema.ts, .dto.ts, .repository.ts (interface),
                       .drizzle-repository.ts, .service.ts, .controller.ts, .router.ts
  app.ts, server.ts
```

Layering: router (paths) → controller (parse and validate with zod, call the service) → service (rules; depends on repository **interfaces**) → `Drizzle*Repository` (the only code that touches SQL). There is no base repository class; each module declares the interface it needs. Classes get their dependencies through the Awilix cradle (`Pick<Cradle, ...>`), so tests can register fakes. Every query is scoped by `userId`, and other users' rows answer 404.

Auth: `POST /auth/register|login|refresh|logout`, `GET /auth/me`. Access tokens are short-lived HS256 JWTs (15 min); refresh tokens are random, stored only as SHA-256 hashes, rotated on each use, and reusing a rotated token revokes its whole family. Passwords use argon2 (`Bun.password`).

API (all under `/api`, Bearer token required except `/auth/*`): `/subjects` CRUD; `/subjects/:id/key-points` (list, create) and `/key-points/:id` (get, patch incl. move with cycle check, delete); `/key-points/:kpId/notes` (list takes optional `?q=` to search that key point's notes; each note carries a `preview`, never `content_text`) and `/notes/:id` (PUT needs `version`, stale writes get 409 `version_conflict`; `content_text` is derived server-side); `/key-points/:kpId/threads`, `POST /key-points/:kpId/tutor` (SSE events `thread`, `status`, `notice`, `delta`, `done`, `title`, `error`), `GET /tutor/capabilities`, `POST /threads/:id/note`, `/threads/:id/messages`, `DELETE /threads/:id`.

Errors: everything the API reports on purpose extends the abstract `HttpError` (`shared/errors/`: `BadRequestError`, `ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, plus domain classes such as `EmailTakenError` and `VersionConflictError` whose `code` the client reacts to). Services and repositories just throw them and do not try/catch, except where there is real logic to run on failure (JWT verification, saving a partial tutor reply). One global `errorHandler` (with `notFound`) maps `HttpError`, `ZodError`, Hono `HTTPException` and Postgres unique/foreign-key violations to `{ error: { code, message, requestId, details? } }`; anything else is logged as a JSON line with request id, method, path and user id and answered with a generic 500. A `requestId` middleware sets or keeps `X-Request-Id` and echoes it in the header.

Responses: every successful JSON response is `{ data, message?, meta? }` (`ApiResponse<T, M>` in `shared/http/response.ts`). Controllers return it through `ok(c, data, { message, meta })` or `created(...)` (201); deletes and logout answer `{ data: null, message }` with 200 rather than 204. `meta` is reserved for things like `PaginationMeta` once list endpoints page. The tutor SSE stream is the one unwrapped response. The frontend unwraps it with `unwrap<T>()` inside each `lib/api/<entity>.ts` function. Hardening: `authGuard` protects all routes but `/auth/login|register|refresh|logout`; `secureHeaders`, a 2 MiB body limit (413) and in-memory rate limits on login/register/refresh (429 with `Retry-After`) are set in `app.ts`. `POST /auth/logout-all` and `/auth/change-password` are guarded; sign-up rejects a password equal to the email.

Tutor: the service builds a system prompt from the key point's title, path and description, and adds the learner's notes to a message only when they attach them (`noteIds`, max 5, size-capped). History is trimmed by a 24000-character budget over the last 60 messages and sent through an `LlmClient` (`MockLlmClient` or `RiverLlmClient`, chosen by `LLM_PROVIDER`; River is OpenAI-compatible Chat Completions over SSE via plain `fetch`). One reply streams per thread at a time (409 otherwise). The assistant message is saved when the stream ends, including a partial one if the client disconnects, with token counts recorded. SSE events: `thread`, `delta`, `done`, `title` (auto-title for new threads), `error`. Modes `send`, `regenerate`, `edit`; messages are paged (`?page&pageSize`, page 1 newest). Env: `LLM_PROVIDER`, `RIVER_API_KEY`, `RIVER_BASE_URL`, `RIVER_MODEL`, `LLM_MAX_TOKENS`, `LLM_REASONING_EFFORT`, `LLM_TIMEOUT_SECONDS`. Quotes: the learner can select reply text, add a comment and ask the AI about it; quotes (`{text,comment}`) are stored on the user message and rendered into history. Note from chat: `POST /threads/:id/note` has the AI write a knowledge-only study note (no user questions) from the conversation, creating a note (201) or appending to an existing one (200, existing content is never rewritten; `NOTHING_NEW` means nothing is added); the UI offers it in a dialog with optional extra instructions, and a dropdown switches between threads. Web search and reading (TinyFish, `TINYFISH_API_KEY`, `TINYFISH_SEARCH_URL`, `TINYFISH_FETCH_URL`; all off when the key is empty): the learner toggles "Search the web" per message, can attach saved Sources/Links (`attachmentIds`, max 5, PDFs read through TinyFish Fetch), and up to 3 URLs pasted in a message are read automatically. Before streaming, the service gathers results (`tutor.context.ts`), emits `status`/`notice` events, stores the reference text and `citations` on the user message (`context`, `citations`, `web_search`, `attachment_ids`), and the prompt treats it as untrusted data to cite. Regenerate reuses the stored flags. API keys stay server-side.

## Domain model (draft)

```
Subject { id, title, createdAt }
KP      { id, subjectId, parentId | null, title, description, position, noteCount, sourceCount, linkCount }
Attachment { id, kpId, kind: 'note' | 'url' | 'reference', title, body | url }
```

SQL: `subjects`, `key_points` (adjacency list via `parent_id`), `attachments` (FK to `key_points`).

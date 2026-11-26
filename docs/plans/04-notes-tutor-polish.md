# Phase 4: notes and pagination

Status: notes part built, waiting for owner browser check. Pagination skipped (its default was messages only, which belong to the paused tutor). **The Tutor/LLM section is paused by the owner; skip it.** Depends on: phases 0-3 not required.

## Notes
- [x] Note delete control in the notes list with a confirm dialog. Rename not built: a note's title follows its first line, so a separate rename would be overwritten on the next autosave.
- [x] 409 `version_conflict` UX: when a save conflicts, refetch and offer "keep mine / take theirs" instead of only a toast.
- [x] Search notes within a subject: `GET /subjects/:id/notes/search?q=` using `content_text` (Postgres `ILIKE` first, `tsvector` later) and a search box on the workspace. Needs your input below.
- [ ] Image upload for notes (currently URL only) is out of scope until storage is chosen.

## Tutor / LLM (PAUSED, replaced by [06-ai-tutor.md](06-ai-tutor.md))
- [ ] Verify `tutorApi.send` surfaces the SSE `error` event and a 401 mid-stream (refresh then retry once).
- [ ] Rename thread (`PATCH /threads/:id`) and "new chat" button state.
- [ ] Per-user LLM provider/key settings: backend `user_settings` table storing an encrypted key, endpoint `GET/PUT /settings/llm`, tutor service reads it. Frontend settings form. Needs your input below.
- [ ] Stop button leaves a partial assistant message saved (already done in service `finally`; verify in UI).

## Pagination (uses `PaginationMeta`)
- [ ] Backend: `?page&pageSize` (defaults 1/50, max 100) on `GET /key-points/:kpId/notes`, `/threads`, `/threads/:id/messages`; respond `ok(c, rows, { meta })`.
- [ ] Frontend: widen `unwrap` to also return `meta` for paged calls (add `unwrapPaged`), use `useInfiniteQuery` for messages (load older on scroll up) and notes.

## Needs your input
- [x] Note search: built now.
- [x] Pagination: deferred with the tutor work.

## Done condition
Typecheck clean; owner checks the conflict dialog and chat history paging.

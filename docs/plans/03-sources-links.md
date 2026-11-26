# Phase 3: sources and links (new backend module)

Status: built, waiting for owner to apply migration 0001 and browser check. Decisions used: single attachments table, no link-title auto-fetch.

Today the Sources and Links tabs are placeholders and `sourceCount` / `linkCount` have no backend table behind them.

## Design (confirm under Needs your input)
One table `attachments`: `id, user_id, kp_id, kind ('source' | 'link'), title, url (nullable for a reference with no URL), note (text, optional), created_at, updated_at`. `source` = reference material (book, paper, video, may have no URL); `link` = a URL.

## Backend (module `attachments`)
- [x] Schema `attachments.schema.ts` plus drizzle migration (owner applies).
- [x] DTOs (zod): create `{ kind, title, url?, note? }` (url must be http/https when present; required for `link`), update (partial).
- [x] Repository interface + `DrizzleAttachmentsRepository`, always scoped by `userId` and `kpId` ownership.
- [x] Service, controller, router: `GET /key-points/:kpId/attachments?kind=`, `POST /key-points/:kpId/attachments`, `PATCH /attachments/:id`, `DELETE /attachments/:id`. Register in container and `app.ts` behind `authGuard`.
- [x] Replace the placeholder counts in `key-points` list, `recent` and subject summaries with real `count` queries (raw SQL with aliases, see `subjects.drizzle-repository.ts` for the ambiguity pitfall).
- [x] Optional: fetch page title for a link on create (server-side, with SSRF guard: block private IPs, 5 s timeout). Skip unless chosen below.

## Frontend (new module `features/attachments/`, layout per README)
- [x] `lib/api/attachments.ts` (types `Attachment`, `AttachmentKind`, `attachmentsApi`), export from `index.ts`.
- [x] Hooks `useAttachments(kpId, kind)`, create/update/delete with count refresh (extract the notes `useRefreshCounts` into a shared util).
- [x] `components/forms/AttachmentForm.tsx` (kind-aware: link requires URL; source has optional URL and note), used for add and edit.
- [x] `components/dialog/AttachmentDialog.tsx` (add/edit shell) and `components/dialog/DeleteAttachmentDialog.tsx`.
- [x] `components/SourcesPanel.tsx` and `components/LinksPanel.tsx` (lists; links open in a new tab with `rel="noopener noreferrer"`), mounted in the KP details tabs.
- [x] Wire chips and box stats to the real counts; remove placeholder text.
- [x] Give the tutor the KP's sources/links titles as context: **paused with the LLM work**, skip.

## Needs your input
- [x] Confirm the single `attachments` table design (or separate `sources` and `links` tables).
- [x] Auto-fetch link titles? (default: no)

## Done condition
Typecheck clean on both sides; migration generated; owner checks add/edit/delete and counts.

# Phase 8: web reading, revision notes, generation progress, workspace polish

Status: BUILT and browser-checked. Migration 0009 (`teaching_records.note_id`) applied. After the check, the note converter learned `[text](https://…)` links (so Sources are clickable) and the note prompt no longer leaks section descriptions into headings.

## Why
- Today both features only see search **snippets** (a sentence or two per hit). Teaching fetches pages only for links the learner saved; generation never fetches anything.
- A finished session leaves a short record (summary, level, gaps) and deletes the transcript, so nothing the learner can revise from survives.
- The generate dialog shows one spinner for the whole wait (often 20 to 60 s) and can be closed mid-run, which throws the work away.
- The empty subject screen is a lone box in a large canvas with the add field pinned below it.

## Defaults chosen by Claude (change if wanted)
- Web reading: search, then fetch the **top 3** results (video hosts and already-saved links skipped). Page text budget: teaching 8k chars (up from 4k snippets), generation 6k. Fetch failures become notices, never errors.
- Revision note: **on by default** at finish, with a checkbox to skip it. One note per session, titled "<key point>: revision notes", editable like any note.
- Generation progress streams over SSE (same event shapes as teaching). The dialog cannot be closed while running; a **Stop** button cancels instead.

## A. Web reading (backend)
- [x] `shared/web/research.ts`: `research(web, query, { pages: 3, skip: string[], signal })` → `{ hits, pages, failed }`. Search, pick top N non-video URLs not in `skip`, `fetchPages`, return. Emits nothing itself; callers yield status lines.
- [x] Teaching `gatherContext`: replace the bare search with `research` (skip = saved link URLs). Statuses: "Searching the web", "Reading 3 pages". Context section "Web pages" (fetched text, cut to budget) plus "Other results" (remaining snippets). Citations include fetched pages.
- [x] Generation: same helper, query as today. Prompt gets page text under "Reference material (untrusted)".
- [x] Mock web tools return canned pages so tests and the mock LLM path still work.

## B. Revision note at finish
- [x] `POST /teaching/:id/finish` body `{ note?: boolean }` (default true).
- [x] When `note`: a second LLM call (Markdown, not JSON) from the transcript + the session's saved context: sections **Overview**, **Key ideas**, **Worked examples**, **Common mistakes** (the learner's own misconceptions, corrected), **Check yourself** (3 to 5 questions with collapsed answers as a list), **Gaps to revisit**, **Sources** (links from citations). Converted with `notes/markdown-to-doc.ts`, saved via `NotesService.create`.
- [x] Record and note are written before messages are deleted; if the note call fails the record is still saved and the response carries `noteError`.
- [x] Response: `{ record, noteId?: string, noteError?: string }`.
- [x] Frontend: "Finish" opens a small confirm dialog (`dialog/FinishSessionDialog.tsx`) with the checkbox "Write a revision note from this session" (on). While finishing: status "Writing record and note…", not closable. After: toast "Note saved" with an **Open** action to the Notes tab; record card shows a "Revision note" link when it has one.
- [x] `teaching_records` gets a nullable `note_id` (uuid, set null when the note is deleted) so the record card can link to its note. One small migration (owner runs it).

## C. Generation progress (backend + dialog)
- [x] `POST /subjects/:id/key-points/generate` becomes SSE: `status` ("Reading your key points", "Searching the web", "Reading 3 pages", "Drafting key points", "Checking the draft"), `notice`, `result` (`{ mode, items }`), `error`, `done`.
- [x] Client `generateStream(subjectId, body, signal, handlers)` reusing the teaching SSE reader.
- [x] Dialog: vertical step list (done ✓ / current spinner / pending muted) plus elapsed seconds; notices under it. While running: X hidden, Esc and backdrop ignored (`Modal` gets `locked` prop), only **Stop** (aborts the stream). Accept also locks while saving.
- [x] Preview: count of selected items in the footer, collapse/expand all, depth shown by indent guides.

## D. Workspace polish (empty subject and graph)
- [x] Empty subject: the root box sits with a centred card under it inside the canvas: "Start this subject" with **Generate outline** (primary, Sparkles) and **Add key point** (secondary). No dashed box below the canvas.
- [x] Add key point: the input opens as a small panel floating at the top of the canvas (titled with the node it adds to, not anchored to it), Enter adds and keeps it open for the next one, Esc closes. Replaces the full-width bar under the canvas.
- [x] Root box styled as the subject (icon, slightly larger, primary tint) so it reads differently from key points.
- [x] Canvas height follows the viewport (`min-h` of the remaining space) instead of a fixed block; the help line becomes a small `?` tooltip on the zoom controls.
- [ ] Optional from phase 7: level badge on taught key points (`taughtLevel`).

## Order
A → C (shares the SSE reader and research helper) → B → D. Browser check after each.

## Needs owner action
- None. (Migration 0009 applied.)

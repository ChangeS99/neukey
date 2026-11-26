# Teaching stages: plan

A teaching session stays one session per key point, but each Bloom level becomes a **stage** inside it. Moving between stages saves a short checkpoint. A final **Review** stage checks the levels together, and the record and revision note are written from the checkpoints and the review rather than from the full transcript.

## Goals

- Each level builds on what the learner showed at lower levels.
- Going back to a level updates what later levels see, without syncing separate sessions.
- Long sessions stay cheap and coherent: the prompt holds one stage's chat plus short summaries.
- Finishing records the level the learner *showed* (from Review) next to the level they *chose*.
- Review is advisory: the learner can always finish.

## Data model (one migration, which the user runs with `bun run db:migrate`)

`teaching_messages`
- Add `level text not null default 'remember'`: the stage the message was sent in. Existing rows get the default. Only active sessions have messages, so the backfill is harmless.

New table `teaching_checkpoints`, with one row per session and stage:

| column | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `session_id` | uuid fk → teaching_sessions, cascade | |
| `stage` | text | a Bloom level, `review`, or `rolling:<level>` (see Conversation length) |
| `summary` | text | 2–5 sentences on what the learner showed |
| `misconceptions` | jsonb string[] | |
| `gaps` | jsonb string[] | |
| `verdict` | text null | `solid` / `shaky` / `missing`; set only by Review, per level, inside `review` |
| `covers_until` | timestamptz | the last message this summary includes |
| `updated_at` | timestamptz | |
| unique `(session_id, stage)` | | written with an upsert, so revisiting a stage rewrites its checkpoint |

`teaching_sessions`
- `level` keeps its meaning (the current stage) but can also be `review`. Widen the type to `BloomLevel | "review"`.
- Drop `ready` (unused since the level became user-controlled).

`teaching_records`
- Add `verified_level text null`: the highest level Review judged `solid`. It is null when Review was skipped.
- Add `levels jsonb not null default '[]'`: per-level results `{ level, verdict, summary }` taken from the checkpoints.
- `bloom_level` stays as the highest level the learner worked at.

## Backend flow

### Changing stage: `PATCH /api/teaching/:id { level }`
1. If the stage being left has messages newer than its checkpoint's `covers_until`, write its checkpoint with one LLM call (the summarise prompt below) and upsert it.
2. Set `session.level`.
3. Return the session and the updated checkpoint list. The UI shows a short "Saving the Apply stage…" state while this runs. It takes a few seconds, so the endpoint should stream a status or the UI should show a spinner.
4. If the summary call fails, still switch the level, keep the old checkpoint (if any) and return a notice. The next stage change or finish retries.

### Each tutor turn
The prompt is built fresh every turn from:
- the key point, the stored reference material, and the who-has-seen-what rule (unchanged);
- the **current stage** and what it asks for;
- **checkpoints of the other stages**: lower levels as "what the learner has shown", higher levels (if they went back down) as "already covered later";
- if the stage changed since the tutor's last reply, a one-line note: "The learner just moved from X to Y. Respond to their answer, then continue at Y.";
- **messages from the current stage only**, preceded by its `rolling:<level>` summary if one exists.

### Review stage
- Unlocked once at least one level checkpoint exists. It covers only the levels that have checkpoints.
- Review prompt: ask 3–6 mixed questions that span the covered levels, one at a time, and lean on the gaps and misconceptions in the checkpoints. When done, or when the learner asks to finish, end the reply with nothing special. The verdict is written separately.
- On Finish (or on leaving Review), one summarise call writes the `review` checkpoint, with a verdict per covered level plus overall gaps.

### Finish
1. Checkpoint the current stage if it has unsummarised messages.
2. If Review ran, read the verdicts; `verified_level` is the highest level that is `solid` with every lower covered level also `solid`.
3. Write the record from the checkpoints: `summary`, `bloom_level`, `verified_level`, `levels`, merged `misconceptions` and `gaps`. This is a short LLM call over the checkpoints, not the transcript.
4. Write the revision note from the checkpoints, the review and the reference material. Its "Common mistakes" and "Gaps to revisit" sections come straight from the checkpoints.
5. Delete messages and checkpoints, as today.

## Conversation length

- Per-turn history = the current stage's messages only.
- If those exceed the history budget (24k characters today), summarise the oldest messages into `rolling:<level>` with the same summarise prompt, updated in place, and send only the recent messages in full. Trigger it when the stage goes over budget, not every turn.
- After about 15 learner messages in one stage, the prompt asks the tutor to suggest in one sentence moving up or going to Review (once, not every turn).
- The record and note no longer depend on the transcript budget, because they read checkpoints.

## Prompts (in `teaching.prompt.ts`)

- `buildTeachingSystemPrompt`: add the checkpoints section, the stage-change line, the rolling summary and the length nudge.
- `buildReviewSystemPrompt`: new.
- `buildCheckpointSystemPrompt` and `buildCheckpointUserMessage`: new. They return JSON `{ summary, misconceptions, gaps }`, or for Review `{ levels: [{ level, verdict, summary }], gaps }`. Validate with zod. On a parse failure, retry once, then save the summary as plain text with empty lists.
- Record and note prompts: take checkpoints instead of the transcript.

## App

- **Bloom bar:**
  - each pill shows a checkpoint state: no dot (not visited), dot (visited), check (checkpoint saved);
  - a **Review** pill after Create, disabled until a checkpoint exists;
  - clicking another stage shows "Saving <stage>…" on the old pill while the checkpoint is written.
- **Message list:** a thin divider ("Apply") where the stage changes. Messages from other stages stay visible but are dimmed slightly, to show they are not in the tutor's current focus.
- **Checkpoints panel:** a small collapsible "What you've shown" list under the bar with each stage's summary. The learner should see what the tutor carries forward.
- **Finish dialog:** shows the chosen level and, if Review ran, the verified level and per-level verdicts. If Review didn't run, a hint: "Run Review to check your levels before finishing" with **Finish anyway**.
- **Records view:** show `verified_level` next to `bloom_level`, plus the per-level results.

## Order of work

1. **Schema and migration.** The user runs the migration. Update the repository methods for checkpoints and message levels.
2. **Checkpoint prompt and service method**, with zod validation and fallback.
3. **Stage-aware turns:** tag messages, filter history by stage, add checkpoints to the prompt, add the stage-change line.
4. **Level change writes the checkpoint** (PATCH flow and UI saving state).
5. **Rolling summary and length nudge.**
6. **Review stage:** prompt, pill, and checkpoint verdicts.
7. **Finish from checkpoints:** record fields, note prompt, finish dialog, records view.
8. **Drop `ready`**, in the same migration as step 1 if the work goes in together.

Each step leaves the app working. Steps 1–4 already fix the "tutor doesn't know the level changed" issue and the length problem for multi-stage sessions.

## Open questions

1. **Review questions:** a fixed count (for example 5), or should the tutor decide when it has enough evidence? The plan assumes the tutor decides, with a maximum of 6.
2. **Next session on the same key point:** should it start from the previous record's per-level results (for example, skip to the first `shaky` level)? Not in this plan; it would be a small follow-up.
3. **Dimming old stages in the chat:** do you want it, or should all messages look the same?
4. **The checkpoint panel:** always visible, or collapsed by default?

## Not in this plan

- Separate sessions per level (rejected: the sync cost is high and lower-level gaps surface during higher-level work).
- Making Review a hard gate on Finish (rejected: it traps the learner when the tutor is too strict).
- Reading uploaded file contents, or re-gathering reference material mid-session.

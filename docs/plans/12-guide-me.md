# 12 — Guide Me (Tiered Study Roadmap & Expansion Advisor)

Status: draft / ready for implementation

## Goal
Add a **Guide me** button in the subject workspace that opens a persistent, AI-generated study guide for the subject:
- Filters and organizes key points by **Beginner**, **Intermediate**, and **Advanced** levels, highlighting **Focus now** vs. **Later / Advanced** KPs.
- Displays the subject's **KP outline** alongside live progress (taught status, priority, covers).
- Flags KPs that need expansion and provides a tailored **helper prompt** with a one-click action to expand them.
- Persists the guide in PostgreSQL and, on **Refresh**, passes the **previous guide** into the prompt so the updated guide builds on prior recommendations and reflects changes in the tree.

---

## 1. Data Model (`subject_guides`)

- Add `subject_guides` table in `backend/src/modules/subjects/subjects.schema.ts` (or `key-points.schema.ts`):
  - `id`: `uuid` PK
  - `subjectId`: `uuid` FK → `subjects.id` (`onDelete: "cascade"`, unique per subject)
  - `userId`: `uuid` FK → `users.id` (`onDelete: "cascade"`)
  - `guide`: `jsonb` storing:
    - `summary`: short overview of the learning path
    - `tiers`: `{ beginner: { focusNow: string[]; next: string[] }; intermediate: { focusNow: string[]; next: string[] }; advanced: { focusNow: string[]; next: string[] } }` (KP IDs)
    - `expansions`: `{ kpId: string; reason: string; helperPrompt: string; target: "nested" | "cover" }[]`
  - `kpCountSnapshot`: `integer` (to detect outline changes)
  - `createdAt`, `updatedAt`: timestamps

---

## 2. Backend API & AI Prompt

- `GET /subjects/:subjectId/guide`: Returns the saved guide (or `null` if none yet).
- `POST /subjects/:subjectId/guide`: Generates (or refreshes) the guide and upserts `subject_guides`:
  - Loads all `key_points` (titles, descriptions, priority, covers, attachment/note counts) + learner progress (`latestRecordsForSubject` with Bloom levels/gaps + flashcard counts/progress per KP).
  - If a **previous guide** exists, includes it in the prompt (`<previous_guide>`) so the AI preserves continuity, drops deleted KPs, incorporates newly added/compressed KPs, and updates `focusNow` / expansion suggestions **based on the learner's current progress** (moving completed KPs out of `focusNow`, prioritizing weak/gap KPs or next prerequisites).

---

## 3. Frontend UI

- **Header Button** (`SubjectWorkspace.tsx`): Add **Guide me** button next to `Schedule` and `Review`.
- **Guide Me Dialog** (`GuideMeDialog.tsx`):
  - **Level selector**: `Beginner` | `Intermediate` | `Advanced`.
  - **Focus now** vs **Next / Advanced** KP lists (joined against live `keyPoints` so titles, descriptions, covers, and taught badges are always current).
  - **KP Outline** tab/section showing the full tree with tier tags.
  - **Expansion suggestions**: Displays KPs that need expansion with the AI's reason and **helper prompt**, plus a one-click **Expand with this prompt** button that opens `GenerateKeyPointsDialog` pre-filled with `guidance = helperPrompt` (and suggested `target`).
  - **Refresh guide** button (and a staleness notice if `keyPoints.length !== guide.kpCountSnapshot`).

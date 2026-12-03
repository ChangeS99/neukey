# 09 — KP Covers (Preventing Over-Nesting in Key Points)

Status: draft / open for discussion

## Goal
Introduce **KP Covers** — a structured list of subtopics/concepts covered *inside* a key point — so learners and AI generation don't have to create deep trees of micro-nodes just to capture what a topic includes.

- **Key Point (node in the graph)**: A meaningful study module worthy of its own notes, sources, links, flashcards, and teaching session.
- **Cover item (inside a KP)**: A concept, command, rule, or objective studied *as part of* that key point (`title` + `description`).
- **Priority & Top-Down Breadth-First Ordering**: Both KPs and cover items are ordered by **learning priority / prerequisite order** (what should be learned first). The syllabus and study flow follow a top-down, breadth-first progression—covering core foundations across a level before diving deep into advanced sub-branches.

---

## 1. Data Model & Storage

- **Covers**: Store `{ id, title, description }[]` on `key_points` (via `jsonb` column or a `key_point_covers` table).
- **Priority / Learning Order**: Keep `position` for prerequisite sequence among siblings, and consider adding a lightweight `priority` (e.g., `"core" | "standard" | "deep"`, defaulting to `"standard"`) on `key_points` in `backend/src/modules/key-points/key-points.schema.ts` so top-down BFS can weigh both *depth/order* and *importance*.

| Option | Shape | Pros | Cons |
| :--- | :--- | :--- | :--- |
| **A. `jsonb` column on `key_points`** | `covers: jsonb` storing `{ id, title, description }[]` | Zero extra joins; loaded automatically with every KP; atomic updates & bulk tree creation | Harder to query/reference individual cover items from other tables |
| **B. `key_point_covers` table** | `(id, keyPointId, title, description, position)` | Normalized; easy to add per-item fields later (e.g., mastery/checked state) | Extra query/join on KP list & tree endpoints |

Option A (`jsonb`) is the fastest to ship and fits the current tree-loading pattern (`GET /subjects/:id/key-points`). Option B is better if cover items will ever have independent state (like per-item mastery or flashcard links).

---

## 2. Backend & AI Integration

1. **DTO & Validation** (`backend/src/modules/key-points/key-points.dto.ts`)
   - Add `CoverItem` (`{ id: string; title: string; description: string }`) to `ApiKeyPoint`, create/update inputs, and tree-creation payloads.
2. **AI Syllabus Generation ("Expand key point")** (`backend/src/modules/key-points/key-points.generate-prompt.ts`, `key-points.generate.ts`, `app/features/tree/components/dialog/GenerateKeyPointsDialog.tsx`)
   - Add a generation target option in **Expand key point** so the user can choose to generate:
     - **Nested key points** (adds child nodes to the tree, current behavior), or
     - **KP cover items** (adds cover items to the current KP without deepening the tree).
   - Update `outline` mode to prefer shallower, breadth-first trees (e.g., depth 2–3) where KPs and their `covers` are ordered by **learning priority / prerequisite order** (foundations across the breadth before deeper/advanced details).
   - Update `expand` mode's `"basic"` verdict: instead of cramming details into a 1–2 sentence `suggestedDescription`, allow returning ordered `covers` for the parent KP.
   - Update `gaps` mode to detect missing cover items as well as missing child KPs, placing them in the right prerequisite order.
   - **Priority-aware expansion opinion**: Before/during expansion, let the AI inspect the full subject tree (positions, priorities, and taught status) and surface an opinion if a higher-priority or prerequisite KP elsewhere in the tree should be expanded/covered first, or if the proposed subtopics belong under a different KP—leaving the final choice to the user.
3. **Compress Nested KPs → KP Cover (AI Judge + User Decision)**
   - **Step 1 — Judge Prompt**: Send the parent KP and its nested children (titles, descriptions, and counts of notes/sources/links/flashcards) to an LLM judge endpoint.
   - **Step 2 — Opinion & Recommendation**: The judge returns a verdict (`"compress" | "keep_nested" | "partial"`), a clear explanation/reasoning, and a suggested preview of the resulting cover items (flagging any child KPs that have notes, sources, links, or flashcards so nothing is silently lost).
   - **Step 3 — User Confirmation**: Present the judge's opinion and proposed cover items in a dialog; the **final decision is always the user's** (confirm to compress, adjust, or cancel and keep nested).
   - **Step 4 — Transactional Compression**: On confirmation, append/merge the chosen items into the parent's `covers` and remove the compressed child KPs in a single transaction.
4. **Teaching (`liveContext`) & Flashcards** (`backend/src/modules/teaching/teaching.service.ts`, `teaching.context.ts`, `teaching.prompt.ts`)
   - `Teach me` already rebuilds `liveContext` on **every turn** (via `formatSubjectTree` + `latestRecordsForSubject` in `teaching.service.ts`).
   - Update `formatSubjectTree` and `keyPointLines` so every turn's prompt includes:
     - The current KP's `covers` list (`title` + `description`) in priority order so the tutor teaches foundational items before advanced ones.
     - Up-to-date KPs, cover summaries/counts, and taught status across the subject tree (preserving top-down BFS / priority order), so the tutor knows what foundational topics should come first and what has already been taught.
   - Pass `covers` into flashcard generation prompts as well so generated cards cover every item on the checklist.
5. **Promote to Key Point (Optional)**
   - Allow turning a cover item into a real child `KeyPoint` (creating the child KP and removing the item from `covers`) when a topic grows large enough to need its own notes/flashcards.

---

## 3. Frontend UI

1. **Graph Card** (`app/features/tree/components/KeyPointBox.tsx`)
   - Keep the card compact; optionally show a cover-item count indicator in the stats row.
2. **Expand / Details Dialog** (`app/features/tree/components/dialog/KeyPointDetailsDialog.tsx`)
   - Display a **Covers** section (title + description for each item) alongside the **Nested key points** section.
3. **Key Point Study View** (`app/features/kp-details/components/KpDetailsView.tsx`)
   - Show the KP's cover items in the header/overview (or a collapsible "What this covers" section) so learners have a clear checklist while reading notes, reviewing flashcards, or using `Teach me`.
4. **Editing Covers** (`app/features/tree/components/forms/EditKeyPointForm.tsx` or inline in the details dialog)
   - Add UI to add, edit, remove, reorder, and optionally promote cover items.
5. **AI Generation & Compression UI** (`app/features/tree/components/forms/GeneratedTreeForm.tsx`, `GenerateKeyPointsDialog.tsx`, `NodeMenu.tsx`)
   - In `GenerateKeyPointsDialog`, add a toggle/selector for **Output type**: `Nested key points` vs `KP cover`.
   - In `GeneratedTreeForm`, render proposed `covers` under each generated KP in the checklist so users can review/untick them before saving.
   - Add a **Compress to cover...** action (in `NodeMenu` / `KeyPointDetailsDialog`) for KPs that have nested children, opening a dialog that runs the AI judge, shows its opinion + warnings, and lets the user confirm or cancel.

---

## Open Questions for Discussion

1. **Storage**: Do you expect cover items to stay lightweight (`title` + `description`), or might they need per-item state later (e.g., "studied / mastered" checkboxes)?
2. **Where to edit**: Should covers be edited inside the existing `Edit` dialog, directly inside the new Details dialog, or in `KpDetailsView`?
3. **Graph card indicator**: Should `KeyPointBox` show the cover count in its bottom stats row, or keep the box unchanged?
4. **Compression safety**: When compressing nested KPs that already have notes, sources, links, or flashcards, should compression be blocked for those children, warn and delete them on confirm, or auto-merge their notes/links into the parent KP?
5. **Expand key point modes**: In `GenerateKeyPointsDialog`, should the user pick `Nested key points` vs `KP cover` explicitly, or also have an `Auto` option where the AI chooses?
6. **Priority representation**: Should we add an explicit `priority` tier (`"core" | "standard" | "deep"` or `"high" | "medium" | "low"`) alongside `position`, or rely solely on `depth` + `position` for top-down BFS ordering?
7. **"Promote to key point"**: Should we include promoting a cover item into a child KP in v1, or defer it?

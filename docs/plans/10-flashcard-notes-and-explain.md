# 10 — Flashcard Notes, Card Options & Explain Sidebar

Status: agreed / ready for implementation

## Goal
Give every flashcard a **notes** field shown on reveal, add a top **options menu** (`Edit`, etc.) directly on the review card, and add an **Explain** button that opens a temporary AI chat sidebar where any response can be saved to the card's note on hover.

---

## 1. Data Model & Backend (`flashcards`)

1. **`notes` field on `flashcards`** (`backend/src/modules/flashcards/flashcards.schema.ts`, `flashcards.dto.ts`)
   - Add `notes: text("notes").notNull().default("")` on the `flashcards` table (recommended over storing inside `content`, so all 7 `FlashcardType` plugins get it uniformly and updating `notes` never touches scheduled `flashcard_cards`).
   - Include `notes` in `Flashcard`, `QueueItem` (so `ReviewCard` has it immediately), `CreateFlashcardInput`, `UpdateFlashcardInput`, and export/import formats.
   - Add a lightweight `PATCH /flashcards/:id/notes` (or reuse `PATCH /flashcards/:id`) so appending/updating a note from the Explain sidebar is fast and doesn't re-sync card keys.

2. **Temporary Explain Chat Endpoint** (`backend/src/modules/flashcards/`)
   - Add a stateless/ephemeral SSE streaming endpoint, e.g., `POST /flashcards/:id/explain`:
     - **Input**: `{ messages: { role: "user" | "assistant"; content: string }[] }` (empty or initial prompt triggers an automatic explanation of why the answer is right / how it works).
     - **Context**: Loads the flashcard's rendered front/back/choices/notes plus its parent key point (`title`, `description`, `covers`, and brief notes/sources).
     - **Output**: Streams the assistant's explanation over SSE; nothing is persisted in a chat table (temporary per-card conversation).

---

## 2. Frontend UI

1. **Review Card Header & Options Menu** (`app/features/flashcards/components/review/ReviewCard.tsx`)
   - In the top row alongside the KP label (e.g., `User and Group Accounts`), add:
     - **Options (`⋯`)** menu button with **Edit** (and optionally Suspend / Delete later).
     - **Explain** button (shown **after reveal**, i.e., `"shown"` / `"checked"` phases) to toggle the Explain sidebar.
   - **Edit flow**: Clicking **Edit** opens `FlashcardEditor` in a modal/dialog for `item.flashcardId`; saving updates the current `QueueItem` in `ReviewSession` (`pending`) so the card reflects changes right away.

2. **Displaying & Editing Rich-Text `notes` on Reveal** (`ReviewCard.tsx`, `FlashcardEditor.tsx`)
   - In `"shown"` and `"checked"` phases (after the answer is revealed), render a **Note** section below the answer/grade if `notes` is non-empty, using `FlashcardRichText` so it supports rich text (bold, lists, code, math, etc.).
   - Add a rich-text `Notes` field (`RichTextField`) to `FlashcardEditor.tsx` so learners can also write or edit card notes manually.

3. **Temporary, Responsive Explain Sidebar** (new component, e.g. `app/features/flashcards/components/review/ExplainSidebar.tsx`)
   - **Responsive layout**: Side-by-side split view on desktop (so the review card and explanation stay visible together) and an overlay drawer (`Sheet`) on mobile.
   - Automatically starts explaining the current card when opened (or lets the user type a specific question immediately), renders responses with rich text / Markdown, and clears/resets when moving to the next card.
   - **Hover action on every assistant response**: Hovering (and keyboard-focusing) any assistant message bubble reveals an **"Add as note"** button:
     - If `notes` is empty, saves the response directly.
     - If `notes` already has content, lets the user choose **Append** or **Replace** before saving.
     - Immediately updates the active `QueueItem` in `ReviewSession` so the note appears on the card right away.

---

## Decided Preferences

1. **Append vs. Replace**: User decides when a note already exists (**Append** or **Replace**).
2. **Explain visibility & rich text**: **Explain** appears **after reveal**, and both `notes` and Explain responses support rich text.
3. **Responsive layout**: Side-by-side on desktop, overlay drawer (`Sheet`) on mobile.

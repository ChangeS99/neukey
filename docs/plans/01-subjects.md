# Phase 1: subjects

Status: built, waiting for owner browser check. Depends on: nothing.

Backend already has `GET/POST /subjects`, `GET/PATCH/DELETE /subjects/:id`. `subjectsApi.get/update/remove` exist in the frontend but no UI uses them.

## Frontend (follow the component layout in README)
- [x] Dialog shell: shadcn `dialog` and `alert-dialog` installed (owner approved); `components/Modal.tsx` wraps `dialog`. Use `alert-dialog` for delete confirms.
- [x] Hooks `useRenameSubject`, `useDeleteSubject` in `features/subjects/hooks/` (invalidate `subjectKeys.all`, toast on error).
- [x] **Refactor first:** move the inline create form out of `home/NewSubjectCard.tsx` into `features/subjects/components/forms/CreateSubjectForm.tsx` (same behaviour; the card just renders it).
- [x] `forms/RenameSubjectForm.tsx` (inline edit, Enter saves, Esc cancels).
- [x] `dialog/DeleteSubjectDialog.tsx` (alert dialog; states how many key points and notes go, from `keyPointCount` / `noteCount`).
- [x] `dialog/RenameSubjectDialog.tsx` wrapping the rename form (used from the workspace header).
- [x] Subject card overflow menu: Rename, Delete (opens the dialogs above).
- [x] After deleting the open subject, navigate to `/`.
- [x] Empty state on home when there are no subjects.

## Backend
- [x] Verify `PATCH /subjects/:id` validates a non-empty trimmed title and returns the updated subject (add test in phase 5).
- [x] Duplicate titles are allowed (decision: yes unless you object).

## Done condition
Typecheck clean; owner checks rename, delete and redirect in the browser.

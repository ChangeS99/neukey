# Phase 2: key points

Status: built, waiting for owner browser check. Decision used: menu-based "Move to..." (drag-and-drop later); batch reorder endpoint not built.

Backend has `GET/POST` per subject, `GET/PATCH/DELETE /key-points/:id` (PATCH accepts title, description, parentId, position). Frontend only lists and creates.

## Backend
- [x] `PATCH /key-points/:id` with `parentId`: reject moving a key point under itself or a descendant (cycle) with 400; reject a parent from another subject. Add a recursive-CTE check in the repository.
- [x] Reordering: on move/position change, renumber siblings in one transaction so `position` stays dense.
- [x] `DELETE` returns how many descendants were removed in `meta` (`{ removed: n }`) so the UI can say it.
- [x] `PATCH /subjects/:subjectId/key-points/reorder` (batch `[{id, parentId, position}]`) only if drag-and-drop is chosen below.

## Frontend (follow the component layout in README; folders under `features/tree/components/`)
- [x] `keyPointsApi.get/update/remove` plus hooks `useUpdateKeyPoint`, `useDeleteKeyPoint` (invalidate `treeKeys` and `subjectKeys`).
- [x] **Refactor first:** move the add-key-point form out of `workspace/SubjectWorkspace.tsx` into `forms/KeyPointForm.tsx` (create mode: title plus optional parent) so create and edit share it.
- [x] `forms/EditKeyPointForm.tsx` (title and description) used on the details page and in a dialog.
- [x] `dialog/EditKeyPointDialog.tsx`, `dialog/DeleteKeyPointDialog.tsx` (confirm, shows descendant count), `dialog/MoveKeyPointDialog.tsx` (picker of the subject's key points, excludes self and descendants via `getBranchIds`).
- [x] NodeMenu gains: Rename/Edit, Move to..., Delete, each opening its dialog.
- [x] After delete of the selected key point, select its parent.
- [x] Optimistic rename in the graph with rollback on error.

## Needs your input
- [x] Drag-and-drop reparenting/reordering in the graph, or menu-based "Move to..." only? (default: menu-based now, drag later)

## Done condition
Typecheck clean; owner checks edit, move, delete in the graph.

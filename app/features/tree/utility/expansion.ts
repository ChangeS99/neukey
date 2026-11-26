/**
 * The subject root (depth 0) starts open, so a subject opens showing its
 * top-level key points as boxes.
 */
export const DEFAULT_EXPANDED_DEPTH = 1;

export function isExpandedByDefault(depth: number) {
  return depth < DEFAULT_EXPANDED_DEPTH;
}

export function resolveExpanded(stored: boolean | undefined, depth: number) {
  return stored ?? isExpandedByDefault(depth);
}

/** Id of the virtual node that stands for the subject itself at the graph's root. */
export const SUBJECT_ROOT_ID = "subject";

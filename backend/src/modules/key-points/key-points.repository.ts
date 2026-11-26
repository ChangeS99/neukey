import type { GeneratedKeyPoint, KeyPoint, RecentRow, UpdateKeyPointDto } from "./key-points.dto";

export interface KeyPointsRepository {
  listBySubject(subjectId: string): Promise<KeyPoint[]>;
  /** Key points with the most recently edited notes, newest first. */
  listRecent(userId: string, limit: number): Promise<RecentRow[]>;
  /** Finds a key point only if its subject belongs to the user. */
  findForUser(userId: string, id: string): Promise<KeyPoint | null>;
  create(input: {
    subjectId: string;
    parentId: string | null;
    title: string;
    description: string;
    position: number;
  }): Promise<KeyPoint>;
  update(id: string, patch: UpdateKeyPointDto): Promise<KeyPoint | null>;
  /** Moves under `parentId` at `position` (clamped) and keeps sibling positions dense. */
  move(id: string, parentId: string | null, position: number): Promise<KeyPoint | null>;
  /** Deletes with its subtree; returns the number of descendants removed, or null if missing. */
  deleteWithCount(id: string): Promise<number | null>;
  /** Inserts a tree under `parentId`: top-level items from `startPosition`, children from 0. Returns the new rows. */
  createTree(subjectId: string, parentId: string | null, items: GeneratedKeyPoint[], startPosition: number): Promise<KeyPoint[]>;
}

import type { AppContext } from "./app-env";

/** Pagination details, sent as `meta` on list endpoints that page their results. */
export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Every successful JSON response has this shape. `meta` carries things like pagination. */
export interface ApiResponse<T, M = undefined> {
  data: T;
  message?: string;
  meta?: M;
}

/** Every failed JSON response has this shape (built by the global error handler). */
export interface ApiErrorResponse {
  error: { code: string; message: string; requestId: string; details?: unknown };
}

type Options<M> = { message?: string; meta?: M };

/** 200 with `{ data, message?, meta? }`. Use `data: null` when there is nothing to return. */
export function ok<T, M = undefined>(c: AppContext, data: T, options: Options<M> = {}) {
  const body: ApiResponse<T, M> = { data, ...options };
  return c.json(body, 200);
}

/** 201 with the same envelope, for endpoints that create something. */
export function created<T, M = undefined>(c: AppContext, data: T, options: Options<M> = {}) {
  const body: ApiResponse<T, M> = { data, ...options };
  return c.json(body, 201);
}

import { HTTPError } from "ky";

/** Every successful API response is `{ data, message?, meta? }`. */
export type ApiResponse<T, M = undefined> = { data: T; message?: string; meta?: M };

/** Pagination details sent as `meta` on paged list endpoints. */
export type PaginationMeta = { page: number; pageSize: number; total: number; totalPages: number };

/** Every failed API response is `{ error: { code, message, requestId, details? } }`. */
export type ApiErrorResponse = {
  error: { code: string; message: string; requestId: string; details?: unknown };
};

/** Reads a ky request and returns just its `data`. */
export const unwrap = <T>(req: { json<R>(): Promise<R> }): Promise<T> => req.json<ApiResponse<T>>().then((r) => r.data);

/** Reads a ky request and returns the whole envelope, for endpoints that put extra data in `meta`. */
export const unwrapWithMeta = <T, M>(req: { json<R>(): Promise<R> }): Promise<ApiResponse<T, M>> =>
  req.json<ApiResponse<T, M>>();

async function readErrorBody(err: unknown): Promise<Partial<ApiErrorResponse> | undefined> {
  if (!(err instanceof HTTPError)) return undefined;
  if (err.data && typeof err.data === "object") return err.data as Partial<ApiErrorResponse>;
  if (typeof err.data === "string") {
    try {
      return JSON.parse(err.data) as Partial<ApiErrorResponse>;
    } catch {
      return undefined;
    }
  }
  try {
    return (await err.response.clone().json()) as Partial<ApiErrorResponse>;
  } catch {
    return undefined;
  }
}

/** Machine-readable code from the server's error body (e.g. `version_conflict`), if any. */
export async function errorCode(err: unknown): Promise<string | undefined> {
  return (await readErrorBody(err))?.error?.code;
}

/** Message from the server's error body, or a fallback. */
export async function errorMessage(err: unknown, fallback = "Something went wrong"): Promise<string> {
  const message = (await readErrorBody(err))?.error?.message;
  return message || fallback;
}

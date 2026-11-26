import type { ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { ZodError } from "zod";
import { BadRequestError, ConflictError, HttpError, InternalError, NotFoundError, TooManyRequestsError, ValidationError } from "../errors";
import type { AppEnv } from "../http/app-env";

type Envelope = { error: { code: string; message: string; requestId: string; details?: unknown } };

/** Postgres error code from a driver error, which Drizzle may wrap in `cause`. */
function pgCode(err: unknown): string | undefined {
  for (let e = err as { code?: unknown; cause?: unknown } | undefined, i = 0; e && i < 4; e = e.cause as typeof e, i++) {
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) return e.code;
  }
  return undefined;
}

/** Turns anything thrown into an HttpError so there is one place that decides the response. */
function normalise(err: unknown): HttpError {
  if (err instanceof HttpError) return err;
  if (err instanceof ZodError) return new ValidationError(err.issues);
  if (err instanceof HTTPException) {
    return err.status === 404 ? new NotFoundError("Route") : new BadRequestError(err.message);
  }
  const code = pgCode(err);
  if (code === "23505") return new ConflictError("This already exists");
  if (code === "23503") return new BadRequestError("A referenced item does not exist");
  return new InternalError();
}

export const errorHandler: ErrorHandler<AppEnv> = (err, c) => {
  const requestId = c.get("requestId");
  const httpError = normalise(err);

  if (httpError.status >= 500) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId,
        method: c.req.method,
        path: c.req.path,
        userId: c.get("userId"),
        error: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : String(err),
      }),
    );
  }

  const body: Envelope = {
    error: {
      code: httpError.code,
      message: httpError.message,
      requestId,
      ...(httpError.details !== undefined && { details: httpError.details }),
    },
  };
  if (httpError instanceof TooManyRequestsError) c.header("Retry-After", String(httpError.retryAfterSeconds));
  return c.json(body, httpError.status);
};

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  c.json({ error: { code: "not_found", message: "Route not found", requestId: c.get("requestId") } }, 404);

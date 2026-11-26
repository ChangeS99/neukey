/** Status codes the API deliberately returns for client and server faults. */
export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 413 | 422 | 429 | 500 | 502;

/**
 * Base class for every error the API reports on purpose. Throw a subclass from
 * anywhere; the global error handler turns it into the JSON envelope.
 */
export abstract class HttpError extends Error {
  abstract readonly status: ErrorStatus;
  abstract readonly code: string;

  constructor(
    message: string,
    /** Extra machine-readable context returned to the client (e.g. validation issues). */
    readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
    Error.captureStackTrace?.(this, new.target);
  }
}

export class BadRequestError extends HttpError {
  readonly status = 400;
  readonly code: string = "bad_request";
}

export class ValidationError extends BadRequestError {
  override readonly code = "validation_error";
  constructor(issues: unknown) {
    super("Invalid request", issues);
  }
}

export class UnauthorizedError extends HttpError {
  readonly status = 401;
  readonly code: string = "unauthorized";
  constructor(message = "Authentication required") {
    super(message);
  }
}

export class ForbiddenError extends HttpError {
  readonly status = 403;
  readonly code = "forbidden";
  constructor(message = "You don't have access to this") {
    super(message);
  }
}

export class NotFoundError extends HttpError {
  readonly status = 404;
  readonly code = "not_found";
  constructor(what: string) {
    super(`${what} not found`);
  }
}

export class ConflictError extends HttpError {
  readonly status = 409;
  readonly code: string = "conflict";
}

export class PayloadTooLargeError extends HttpError {
  readonly status = 413;
  readonly code = "payload_too_large";
  constructor(message = "Request body is too large") {
    super(message);
  }
}

export class TooManyRequestsError extends HttpError {
  readonly status = 429;
  readonly code = "too_many_requests";
  constructor(
    message = "Too many requests, please try again later",
    /** Sent to the client as the `Retry-After` header. */
    readonly retryAfterSeconds = 60,
  ) {
    super(message);
  }
}

/** An upstream service (the LLM provider) failed. The message is user-safe; provider details stay in logs. */
export class BadGatewayError extends HttpError {
  readonly status = 502;
  readonly code = "bad_gateway";
  constructor(message = "The upstream service failed") {
    super(message);
  }
}

export class InternalError extends HttpError {
  readonly status = 500;
  readonly code = "internal_error";
  constructor(message = "Something went wrong") {
    super(message);
  }
}

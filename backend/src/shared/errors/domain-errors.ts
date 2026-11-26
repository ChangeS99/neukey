import { ConflictError, UnauthorizedError } from "./http-error";

/** Errors whose `code` the client reacts to, so they get their own class. */
export class EmailTakenError extends ConflictError {
  override readonly code = "email_taken";
  constructor() {
    super("An account with this email already exists");
  }
}

export class VersionConflictError extends ConflictError {
  override readonly code = "version_conflict";
  constructor() {
    super("This note was changed elsewhere. Reload it and apply your edits again.");
  }
}

export class InvalidCredentialsError extends UnauthorizedError {
  override readonly code = "invalid_credentials";
  constructor() {
    super("Incorrect email or password");
  }
}

export class InvalidRefreshTokenError extends UnauthorizedError {
  override readonly code = "invalid_refresh_token";
  constructor(message = "Invalid refresh token") {
    super(message);
  }
}

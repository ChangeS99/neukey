import { BadRequestError, ConflictError, HttpError, ValidationError } from "@/shared/errors";

/** The key point has no notes, records or sub-points, and no text or direction was given to make cards from. */
export class NoMaterialError extends HttpError {
  readonly status = 422;
  readonly code = "no_material";
  constructor() {
    super("Nothing to make cards from yet. Add a note, finish a teaching session, paste some text, or enter a direction first.");
  }
}

/** Content that fails its type's rules. `message` is the first rule that failed, shown to the learner. */
export class InvalidFlashcardContentError extends ValidationError {
  constructor(message: string, issues: unknown) {
    super(issues);
    this.message = message;
  }
}

/** The response does not fit the card: reveal sent for a typed card, or the wrong number of answers. */
export class ResponseMismatchError extends BadRequestError {
  override readonly code = "response_mismatch";
  constructor(message: string) {
    super(message);
  }
}

/** Only the newest review of a card can be undone, because older undos would overwrite later schedules. */
export class NotLatestReviewError extends ConflictError {
  override readonly code = "not_latest_review";
  constructor() {
    super("Only the latest review of a card can be undone");
  }
}

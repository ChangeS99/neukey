import { BadRequestError } from "@/shared/errors";

/** A provider's key, URL or account was refused when checking it. The message is safe to show. */
export class AiProviderRejectedError extends BadRequestError {
  override readonly code = "ai_provider_rejected";
}

/** A web search key was refused when checking it. The message is safe to show. */
export class WebProviderRejectedError extends BadRequestError {
  override readonly code = "web_provider_rejected";
}

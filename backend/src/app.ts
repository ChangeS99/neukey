import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import { secureHeaders } from "hono/secure-headers";
import { bodyLimit } from "hono/body-limit";
import type { AwilixContainer } from "awilix";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import { PayloadTooLargeError } from "@/shared/errors";
import { requestId } from "@/shared/middleware/request-id";
import { rateLimit } from "@/shared/middleware/rate-limit";
import { errorHandler, notFoundHandler } from "@/shared/middleware/error-handler";

/** Applies a rate limit to POST requests only, so reads on the same path stay unlimited. */
const postOnly = (limit: MiddlewareHandler<AppEnv>): MiddlewareHandler<AppEnv> => (c, next) => (c.req.method === "POST" ? limit(c, next) : next());
/** Applies a rate limit to PUT requests only, so reads and deletes on the same path stay unlimited. */
const putOnly = (limit: MiddlewareHandler<AppEnv>): MiddlewareHandler<AppEnv> => (c, next) => (c.req.method === "PUT" ? limit(c, next) : next());

export function createApp(container: AwilixContainer<Cradle>) {
  const { env, authGuard, authRouter, subjectsRouter, keyPointsRouter, notesRouter, flashcardsRouter, attachmentsRouter, teachingRouter, aiRouter } = container.cradle;

  const api = new Hono<AppEnv>();
  api.use("/auth/login", rateLimit({ windowMs: 60_000, max: 10 }));
  api.use("/auth/register", rateLimit({ windowMs: 60_000, max: 5 }));
  api.use("/auth/refresh", rateLimit({ windowMs: 60_000, max: 30 }));
  api.route("/auth", authRouter.routes());

  // Everything below needs a valid access token.
  api.use("*", authGuard);
  api.use("/ai/providers", postOnly(rateLimit({ windowMs: 60_000, max: 10 })));
  api.use("/ai/web-search", putOnly(rateLimit({ windowMs: 60_000, max: 10 })));
  api.use("/subjects/:subjectId/key-points/generate", rateLimit({ windowMs: 60_000, max: 10 }));
  api.use("/key-points/:kpId/teaching", postOnly(rateLimit({ windowMs: 60_000, max: 10 })));
  api.use("/teaching/:id/reply", rateLimit({ windowMs: 60_000, max: 20 }));
  api.use("/teaching/:id/finish", postOnly(rateLimit({ windowMs: 60_000, max: 10 })));
  api.use("/flashcard-cards/:id/review", postOnly(rateLimit({ windowMs: 60_000, max: 120 })));
  api.use("/flashcard-cards/:id/check", postOnly(rateLimit({ windowMs: 60_000, max: 120 })));
  api.use("/key-points/:kpId/flashcards/generate", postOnly(rateLimit({ windowMs: 60_000, max: 10 })));
  api.use("/key-points/:kpId/flashcards/check", postOnly(rateLimit({ windowMs: 60_000, max: 20 })));
  api.route("/ai", aiRouter.routes());
  api.route("/subjects", subjectsRouter.routes());
  api.route("/", keyPointsRouter.routes());
  api.route("/", notesRouter.routes());
  api.route("/", flashcardsRouter.routes());
  api.route("/", attachmentsRouter.routes());
  api.route("/", teachingRouter.routes());

  const app = new Hono<AppEnv>();
  app.use("*", requestId);
  app.use("*", secureHeaders());
  app.use(
    "*",
    cors({
      exposeHeaders: ["X-Request-Id"],
      origin: env.CORS_ORIGIN.split(",")
        .map((o) => o.trim())
        .filter(Boolean),
      allowHeaders: ["Authorization", "Content-Type", "X-Request-Id", "X-Retried"],
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    }),
  );
  app.use("/api/*", bodyLimit({ maxSize: 2 * 1024 * 1024, onError: () => { throw new PayloadTooLargeError(); } }));
  app.onError(errorHandler);
  app.notFound(notFoundHandler);
  app.get("/health", (c) => c.json({ ok: true }));
  app.route("/api", api);
  return app;
}

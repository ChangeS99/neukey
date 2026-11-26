import type { Context, MiddlewareHandler } from "hono";
import { TooManyRequestsError } from "../errors";
import type { AppEnv } from "../http/app-env";

type Bucket = { count: number; resetAt: number };

/** Client IP from the first `X-Forwarded-For` hop, or a shared "local" bucket when absent. */
const clientIp = (c: Context) => c.req.header("x-forwarded-for")?.split(",")[0]?.trim() || "local";

/**
 * In-memory fixed-window rate limit. Each call gets its own counters, so
 * different routes can have different limits. Single-process only.
 */
export function rateLimit(options: { windowMs: number; max: number; key?: (c: Context) => string }): MiddlewareHandler<AppEnv> {
  const { windowMs, max, key = clientIp } = options;
  const buckets = new Map<string, Bucket>();

  // Expired windows are dropped so the map cannot grow without bound.
  setInterval(() => {
    const now = Date.now();
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }, 60_000).unref();

  return async (c, next) => {
    const now = Date.now();
    const id = key(c);
    let bucket = buckets.get(id);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(id, bucket);
    }
    bucket.count++;
    if (bucket.count > max) {
      throw new TooManyRequestsError(undefined, Math.ceil((bucket.resetAt - now) / 1000));
    }
    await next();
  };
}

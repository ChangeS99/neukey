import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "../http/app-env";

const HEADER = "X-Request-Id";
const SAFE = /^[\w.-]{1,64}$/;

/** Gives every request an id (a safe incoming `X-Request-Id` is kept), echoed in the response header. */
export const requestId: MiddlewareHandler<AppEnv> = async (c, next) => {
  const incoming = c.req.header(HEADER);
  const id = incoming && SAFE.test(incoming) ? incoming : crypto.randomUUID();
  c.set("requestId", id);
  c.header(HEADER, id);
  await next();
};

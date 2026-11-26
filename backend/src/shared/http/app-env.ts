import type { Context } from "hono";

/** Hono environment: what middleware puts on the request context. */
export type AppEnv = { Variables: { requestId: string; userId: string; sessionFamilyId?: string } };
export type AppContext = Context<AppEnv>;

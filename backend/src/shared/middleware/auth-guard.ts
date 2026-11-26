import type { MiddlewareHandler } from "hono";
import { UnauthorizedError } from "../errors";
import type { AppEnv } from "../http/app-env";

export type AccessTokenVerifier = { verifyAccessToken(token: string): Promise<{ userId: string; familyId?: string }> };

/** Requires `Authorization: Bearer <access token>` and sets `userId` (and `sessionFamilyId` when present) on the context. */
export function createAuthGuard(tokens: AccessTokenVerifier): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const header = c.req.header("authorization");
    const token = header?.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) throw new UnauthorizedError();
    const { userId, familyId } = await tokens.verifyAccessToken(token);
    c.set("userId", userId);
    if (familyId) c.set("sessionFamilyId", familyId);
    await next();
  };
}

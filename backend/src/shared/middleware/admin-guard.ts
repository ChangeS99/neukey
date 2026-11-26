import type { MiddlewareHandler } from "hono";
import { ForbiddenError } from "../errors";
import type { AppEnv } from "../http/app-env";

export type AdminCheck = { is(userId: string): Promise<boolean> };

/** Lets only the admin through. Runs after the auth guard, which sets `userId`. */
export function createAdminGuard(admin: AdminCheck): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!(await admin.is(c.get("userId")))) throw new ForbiddenError("Only the admin can change these settings");
    await next();
  };
}

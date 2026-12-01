import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { AuthController } from "./auth.controller";

export class AuthRouter {
  private readonly controller: AuthController;
  private readonly guard: Cradle["authGuard"];

  constructor({ authController, authGuard }: Pick<Cradle, "authController" | "authGuard">) {
    this.controller = authController;
    this.guard = authGuard;
  }

  routes() {
    return new Hono<AppEnv>()
      .post("/register", this.controller.register)
      .post("/login", this.controller.login)
      .post("/refresh", this.controller.refresh)
      .post("/logout", this.controller.logout)
      .get("/me", this.guard, this.controller.me)
      .patch("/preferences", this.guard, this.controller.updatePreferences)
      .get("/sessions", this.guard, this.controller.sessions)
      .delete("/sessions/:id", this.guard, this.controller.revokeSession)
      .post("/logout-all", this.guard, this.controller.logoutAll)
      .post("/change-password", this.guard, this.controller.changePassword);
  }
}

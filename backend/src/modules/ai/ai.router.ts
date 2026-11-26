import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { AiController } from "./ai.controller";

export class AiRouter {
  private readonly controller: AiController;
  private readonly adminGuard: Cradle["adminGuard"];

  constructor({ aiController, adminGuard }: Pick<Cradle, "aiController" | "adminGuard">) {
    this.controller = aiController;
    this.adminGuard = adminGuard;
  }

  /** Models and web search are set up once for the whole workspace, by the admin only. */
  routes() {
    return new Hono<AppEnv>()
      .use("*", this.adminGuard)
      .get("/providers", this.controller.listProviders)
      .post("/providers", this.controller.createProvider)
      .patch("/providers/:id", this.controller.updateProvider)
      .delete("/providers/:id", this.controller.deleteProvider)
      .get("/providers/:id/models", this.controller.listModels)
      .get("/slots", this.controller.listSlots)
      .put("/slots", this.controller.replaceSlots)
      .get("/web-search", this.controller.getWebProvider)
      .put("/web-search", this.controller.putWebProvider)
      .delete("/web-search", this.controller.deleteWebProvider);
  }
}

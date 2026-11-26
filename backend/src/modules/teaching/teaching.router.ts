import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { TeachingController } from "./teaching.controller";

export class TeachingRouter {
  private readonly controller: TeachingController;

  constructor({ teachingController }: Pick<Cradle, "teachingController">) {
    this.controller = teachingController;
  }

  routes() {
    return new Hono<AppEnv>()
      .get("/teaching/capabilities", this.controller.capabilities)
      .get("/key-points/:kpId/teaching", this.controller.view)
      .post("/key-points/:kpId/teaching", this.controller.start)
      .post("/teaching/:id/reply", this.controller.reply)
      .post("/teaching/:id/open", this.controller.open)
      .post("/teaching/:id/finish", this.controller.finish)
      .patch("/teaching/:id", this.controller.setLevel)
      .delete("/teaching/:id", this.controller.delete);
  }
}

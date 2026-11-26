import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { AttachmentsController } from "./attachments.controller";

export class AttachmentsRouter {
  private readonly controller: AttachmentsController;

  constructor({ attachmentsController }: Pick<Cradle, "attachmentsController">) {
    this.controller = attachmentsController;
  }

  routes() {
    return new Hono<AppEnv>()
      .get("/key-points/:kpId/attachments", this.controller.listByKp)
      .post("/key-points/:kpId/attachments", this.controller.create)
      .patch("/attachments/:id", this.controller.update)
      .delete("/attachments/:id", this.controller.delete);
  }
}

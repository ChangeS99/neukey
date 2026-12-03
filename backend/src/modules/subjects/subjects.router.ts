import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { SubjectsController } from "./subjects.controller";

export class SubjectsRouter {
  private readonly controller: SubjectsController;

  constructor({ subjectsController }: Pick<Cradle, "subjectsController">) {
    this.controller = subjectsController;
  }

  routes() {
    return new Hono<AppEnv>()
      .get("/", this.controller.list)
      .post("/", this.controller.create)
      .get("/:id", this.controller.get)
      .get("/:id/export", this.controller.export)
      .get("/:id/guide", this.controller.getGuide)
      .post("/:id/guide", this.controller.generateGuide)
      .patch("/:id", this.controller.update)
      .delete("/:id", this.controller.delete);
  }
}

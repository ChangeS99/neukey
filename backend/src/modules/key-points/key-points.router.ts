import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { KeyPointsController } from "./key-points.controller";

/** Mounted at the API root because it spans two prefixes: /subjects/:subjectId/key-points and /key-points/:id. */
export class KeyPointsRouter {
  private readonly controller: KeyPointsController;

  constructor({ keyPointsController }: Pick<Cradle, "keyPointsController">) {
    this.controller = keyPointsController;
  }

  routes() {
    return new Hono<AppEnv>()
      .get("/subjects/:subjectId/key-points", this.controller.listBySubject)
      .post("/subjects/:subjectId/key-points", this.controller.create)
      .post("/subjects/:subjectId/key-points/generate", this.controller.generate)
      .post("/subjects/:subjectId/key-points/bulk", this.controller.createTree)
      .get("/key-points/recent", this.controller.recent)
      .get("/key-points/:id", this.controller.get)
      .patch("/key-points/:id", this.controller.update)
      .post("/key-points/:id/compress/judge", this.controller.judgeCompress)
      .post("/key-points/:id/compress", this.controller.compress)
      .delete("/key-points/:id", this.controller.delete);
  }
}

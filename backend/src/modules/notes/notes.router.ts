import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { NotesController } from "./notes.controller";

export class NotesRouter {
  private readonly controller: NotesController;

  constructor({ notesController }: Pick<Cradle, "notesController">) {
    this.controller = notesController;
  }

  routes() {
    return new Hono<AppEnv>()
      .get("/subjects/:subjectId/notes/search", this.controller.search)
      .get("/key-points/:kpId/notes", this.controller.listByKp)
      .get("/key-points/:kpId/notes/export", this.controller.exportByKp)
      .post("/key-points/:kpId/notes", this.controller.create)
      .get("/notes/:id/export", this.controller.exportOne)
      .put("/notes/:id", this.controller.update)
      .delete("/notes/:id", this.controller.delete);
  }
}

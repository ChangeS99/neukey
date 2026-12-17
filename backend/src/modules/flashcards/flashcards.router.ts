import { Hono } from "hono";
import type { Cradle } from "@/container/cradle";
import type { AppEnv } from "@/shared/http/app-env";
import type { FlashcardsController } from "./flashcards.controller";

export class FlashcardsRouter {
  private readonly controller: FlashcardsController;

  constructor({ flashcardsController }: Pick<Cradle, "flashcardsController">) {
    this.controller = flashcardsController;
  }

  routes() {
    // /flashcards/queue must be registered before /flashcards/:id so "queue" is not read as an id.
    return new Hono<AppEnv>()
      .get("/flashcards/queue", this.controller.queue)
      .post("/flashcards/bulk-delete", this.controller.bulkDelete)
      .get("/key-points/:kpId/flashcards", this.controller.listByKp)
      .get("/key-points/:kpId/flashcards/export", this.controller.exportByKp)
      .put("/key-points/:kpId/flashcards/order", this.controller.reorder)
      .post("/key-points/:kpId/flashcards", this.controller.create)
      .post("/key-points/:kpId/flashcards/generate", this.controller.generate)
      .post("/key-points/:kpId/flashcards/check", this.controller.checkDraft)
      .post("/key-points/:kpId/flashcards/bulk", this.controller.bulk)
      .get("/subjects/:subjectId/flashcards/counts", this.controller.counts)
      .get("/subjects/:subjectId/flashcards/schedule", this.controller.schedule)
      .get("/subjects/:subjectId/flashcards/stats", this.controller.stats)
      .get("/flashcards/:id", this.controller.get)
      .put("/flashcards/:id", this.controller.update)
      .patch("/flashcards/:id/notes", this.controller.updateNotes)
      .post("/flashcards/:id/explain", this.controller.explain)
      .delete("/flashcards/:id", this.controller.delete)
      .patch("/flashcard-cards/:id", this.controller.suspend)
      .post("/flashcard-cards/:id/check", this.controller.check)
      .post("/flashcard-cards/:id/review", this.controller.review)
      .post("/flashcard-reviews/:id/undo", this.controller.undo);
  }
}

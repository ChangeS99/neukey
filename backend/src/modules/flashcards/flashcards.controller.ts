import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, queryParams, uuidParam } from "@/shared/http/params";
import { streamEvents } from "@/shared/http/event-stream";
import { created, ok } from "@/shared/http/response";
import { bulkDeleteFlashcardsDto, checkDto, explainFlashcardDto, exportFlashcardsQueryDto, flashcardBodyDto, flashcardNotesDto, flashcardsBulkDto, generateFlashcardsDto, queueQueryDto, reorderFlashcardsDto, reviewDto, suspendDto } from "./flashcards.dto";
import type { FlashcardGenerator } from "./flashcards.generate";
import type { FlashcardsService } from "./flashcards.service";

export class FlashcardsController {
  private readonly service: FlashcardsService;
  private readonly generator: FlashcardGenerator;

  constructor({ flashcardsService, flashcardGenerator }: Pick<Cradle, "flashcardsService" | "flashcardGenerator">) {
    this.service = flashcardsService;
    this.generator = flashcardGenerator;
  }

  generate = async (c: AppContext) => {
    const run = await this.generator.prepare(c.get("userId"), uuidParam(c, "kpId"), await jsonBody(c, generateFlashcardsDto));
    return streamEvents(c, run.events);
  };

  checkDraft = async (c: AppContext) => {
    const { check, usedWeb } = await this.generator.checkCard(
      c.get("userId"),
      uuidParam(c, "kpId"),
      await jsonBody(c, flashcardBodyDto),
      c.req.raw.signal,
    );
    return ok(c, { check, usedWeb });
  };

  bulk = async (c: AppContext) => {
    const body = await jsonBody(c, flashcardsBulkDto);
    return created(c, { flashcards: await this.service.bulk(c.get("userId"), uuidParam(c, "kpId"), body.flashcards) }, { message: "Flashcards created" });
  };

  listByKp = async (c: AppContext) => ok(c, { flashcards: await this.service.listByKp(c.get("userId"), uuidParam(c, "kpId")) });

  reorder = async (c: AppContext) => {
    const body = await jsonBody(c, reorderFlashcardsDto);
    await this.service.reorder(c.get("userId"), uuidParam(c, "kpId"), body.ids);
    return ok(c, null, { message: "Flashcard order saved" });
  };

  create = async (c: AppContext) =>
    created(
      c,
      { flashcard: await this.service.create(c.get("userId"), uuidParam(c, "kpId"), await jsonBody(c, flashcardBodyDto)) },
      { message: "Flashcard created" },
    );

  get = async (c: AppContext) => ok(c, { flashcard: await this.service.get(c.get("userId"), uuidParam(c, "id")) });

  update = async (c: AppContext) =>
    ok(c, { flashcard: await this.service.update(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, flashcardBodyDto)) }, { message: "Flashcard saved" });

  updateNotes = async (c: AppContext) => {
    const body = await jsonBody(c, flashcardNotesDto);
    return ok(c, { flashcard: await this.service.updateNotes(c.get("userId"), uuidParam(c, "id"), body.notes) }, { message: "Note saved" });
  };

  explain = async (c: AppContext) => {
    const run = await this.generator.prepareExplain(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, explainFlashcardDto));
    return streamEvents(c, run.events);
  };

  delete = async (c: AppContext) => {
    await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Flashcard deleted" });
  };

  bulkDelete = async (c: AppContext) => {
    const body = await jsonBody(c, bulkDeleteFlashcardsDto);
    const result = await this.service.bulkDelete(c.get("userId"), body.ids);
    return ok(c, result, { message: `${result.deleted} flashcards deleted` });
  };

  exportByKp = async (c: AppContext) => {
    const { format, ids } = queryParams(c, exportFlashcardsQueryDto);
    const { content, contentType, filename } = await this.service.exportByKp(c.get("userId"), uuidParam(c, "kpId"), format, ids);
    c.header("Content-Type", contentType);
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return c.body(content, 200);
  };

  queue = async (c: AppContext) =>
    ok(
      c,
      await this.service.queue(
        c.get("userId"),
        queueQueryDto.parse({
          subjectId: c.req.query("subjectId"),
          kpId: c.req.query("kpId"),
          limit: c.req.query("limit"),
          mode: c.req.query("mode"),
          order: c.req.query("order"),
        }),
      ),
    );

  stats = async (c: AppContext) => ok(c, await this.service.stats(c.get("userId"), uuidParam(c, "subjectId"), c.req.query("tz")));

  counts = async (c: AppContext) => ok(c, await this.service.counts(c.get("userId"), uuidParam(c, "subjectId")));

  schedule = async (c: AppContext) => ok(c, await this.service.schedule(c.get("userId"), uuidParam(c, "subjectId")));

  suspend = async (c: AppContext) => {
    const body = await jsonBody(c, suspendDto);
    return ok(c, { card: await this.service.suspend(c.get("userId"), uuidParam(c, "id"), body.suspended) }, { message: body.suspended ? "Card suspended" : "Card resumed" });
  };

  check = async (c: AppContext) => ok(c, { result: await this.service.check(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, checkDto)) });

  review = async (c: AppContext) => ok(c, await this.service.review(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, reviewDto)));

  undo = async (c: AppContext) => ok(c, { card: await this.service.undo(c.get("userId"), uuidParam(c, "id")) }, { message: "Review undone" });
}

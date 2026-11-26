import { ok, created } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, uuidParam } from "@/shared/http/params";
import { createNoteDto, listNotesQuery, searchNotesQuery, updateNoteDto } from "./notes.dto";
import type { NotesService } from "./notes.service";

export class NotesController {
  private readonly service: NotesService;

  constructor({ notesService }: Pick<Cradle, "notesService">) {
    this.service = notesService;
  }

  listByKp = async (c: AppContext) => {
    const query = listNotesQuery.parse({ q: c.req.query("q") });
    return ok(c, await this.service.listByKp(c.get("userId"), uuidParam(c, "kpId"), query.q));
  };

  search = async (c: AppContext) => {
    const query = searchNotesQuery.parse({ q: c.req.query("q"), limit: c.req.query("limit") });
    return ok(c, await this.service.search(c.get("userId"), uuidParam(c, "subjectId"), query.q, query.limit));
  };

  create = async (c: AppContext) =>
    created(c, await this.service.create(c.get("userId"), uuidParam(c, "kpId"), await jsonBody(c, createNoteDto)), { message: "Note created" });

  update = async (c: AppContext) =>
    ok(c, await this.service.update(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, updateNoteDto)), { message: "Note saved" });

  delete = async (c: AppContext) => {
    await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Note deleted" });
  };
}

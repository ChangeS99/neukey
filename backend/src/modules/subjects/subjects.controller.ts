import { ok, created } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, queryParams, uuidParam } from "@/shared/http/params";
import { createSubjectDto, exportSubjectQueryDto, updateSubjectDto } from "./subjects.dto";
import type { SubjectsService } from "./subjects.service";

export class SubjectsController {
  private readonly service: SubjectsService;

  constructor({ subjectsService }: Pick<Cradle, "subjectsService">) {
    this.service = subjectsService;
  }

  list = async (c: AppContext) => ok(c, await this.service.list(c.get("userId")));

  get = async (c: AppContext) => ok(c, await this.service.get(c.get("userId"), uuidParam(c, "id")));

  create = async (c: AppContext) =>
    created(c, await this.service.create(c.get("userId"), await jsonBody(c, createSubjectDto)), { message: "Subject created" });

  update = async (c: AppContext) =>
    ok(c, await this.service.update(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, updateSubjectDto)), { message: "Subject updated" });

  delete = async (c: AppContext) => {
    await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Subject deleted" });
  };

  export = async (c: AppContext) => {
    const { format } = queryParams(c, exportSubjectQueryDto);
    const { content, contentType, filename } = await this.service.export(c.get("userId"), uuidParam(c, "id"), format);
    c.header("Content-Type", contentType);
    c.header("Content-Disposition", `attachment; filename="${filename}"`);
    return c.body(content, 200);
  };

  getGuide = async (c: AppContext) => ok(c, await this.service.getGuide(c.get("userId"), uuidParam(c, "id")));

  generateGuide = async (c: AppContext) =>
    ok(c, await this.service.generateGuide(c.get("userId"), uuidParam(c, "id"), c.req.raw.signal), {
      message: "Study guide updated",
    });
}

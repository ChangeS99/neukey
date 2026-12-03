import { created, ok } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { streamEvents } from "@/shared/http/event-stream";
import { jsonBody, uuidParam } from "@/shared/http/params";
import { compressKeyPointsDto, createKeyPointDto, createKeyPointTreeDto, generateKeyPointsDto, updateKeyPointDto } from "./key-points.dto";
import type { KeyPointsGenerator } from "./key-points.generate";
import type { KeyPointsService } from "./key-points.service";

export class KeyPointsController {
  private readonly service: KeyPointsService;
  private readonly generator: KeyPointsGenerator;

  constructor({ keyPointsService, keyPointsGenerator }: Pick<Cradle, "keyPointsService" | "keyPointsGenerator">) {
    this.service = keyPointsService;
    this.generator = keyPointsGenerator;
  }

  listBySubject = async (c: AppContext) =>
    ok(c, await this.service.listBySubject(c.get("userId"), uuidParam(c, "subjectId")));

  recent = async (c: AppContext) => {
    const limit = Math.min(Math.max(Number(c.req.query("limit")) || 5, 1), 20);
    return ok(c, await this.service.listRecent(c.get("userId"), limit));
  };

  create = async (c: AppContext) =>
    ok(c, await this.service.create(c.get("userId"), uuidParam(c, "subjectId"), await jsonBody(c, createKeyPointDto)), { message: "Key point created" });

  /** Validation and ownership errors are plain HTTP errors; progress and the result stream as SSE. */
  generate = async (c: AppContext) => {
    const run = await this.generator.prepare(c.get("userId"), uuidParam(c, "subjectId"), await jsonBody(c, generateKeyPointsDto));
    return streamEvents(c, run.events);
  };

  createTree = async (c: AppContext) =>
    created(c, await this.generator.createTree(c.get("userId"), uuidParam(c, "subjectId"), await jsonBody(c, createKeyPointTreeDto)), { message: "Key points added" });

  get = async (c: AppContext) => ok(c, await this.service.get(c.get("userId"), uuidParam(c, "id")));

  update = async (c: AppContext) =>
    ok(c, await this.service.update(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, updateKeyPointDto)), { message: "Key point updated" });

  delete = async (c: AppContext) => {
    const removed = await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Key point deleted", meta: { removed } });
  };

  judgeCompress = async (c: AppContext) =>
    ok(c, await this.generator.judgeCompress(c.get("userId"), uuidParam(c, "id"), c.req.raw.signal));

  compress = async (c: AppContext) =>
    ok(c, await this.service.compress(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, compressKeyPointsDto)), {
      message: "Compressed nested key points into covers",
    });
}

import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { streamEvents } from "@/shared/http/event-stream";
import { ok } from "@/shared/http/response";
import { jsonBody, optionalJsonBody, uuidParam } from "@/shared/http/params";
import { finishTeachingDto, setTeachingLevelDto, teachingReplyDto } from "./teaching.dto";
import type { TeachingService, TeachingTurn } from "./teaching.service";

export class TeachingController {
  private readonly service: TeachingService;

  constructor({ teachingService }: Pick<Cradle, "teachingService">) {
    this.service = teachingService;
  }

  capabilities = async (c: AppContext) => ok(c, await this.service.capabilities(c.get("userId")));

  view = async (c: AppContext) => ok(c, await this.service.view(c.get("userId"), uuidParam(c, "kpId")));

  start = async (c: AppContext) => {
    const turn = await this.service.start(c.get("userId"), uuidParam(c, "kpId"));
    return this.stream(c, turn);
  };

  reply = async (c: AppContext) => {
    const body = await jsonBody(c, teachingReplyDto);
    const turn = await this.service.reply(c.get("userId"), uuidParam(c, "id"), body.text);
    return this.stream(c, turn);
  };

  open = async (c: AppContext) => {
    const turn = await this.service.open(c.get("userId"), uuidParam(c, "id"));
    return this.stream(c, turn);
  };

  finish = async (c: AppContext) => {
    const body = await optionalJsonBody(c, finishTeachingDto);
    const result = await this.service.finish(c.get("userId"), uuidParam(c, "id"), body.note);
    return ok(c, result, { message: "Teaching session finished" });
  };

  setLevel = async (c: AppContext) => {
    const body = await jsonBody(c, setTeachingLevelDto);
    const result = await this.service.setLevel(c.get("userId"), uuidParam(c, "id"), body.level);
    return ok(c, result, { message: "Teaching level set" });
  };

  delete = async (c: AppContext) => {
    await this.service.delete(c.get("userId"), uuidParam(c, "id"));
    return ok(c, null, { message: "Teaching session deleted" });
  };

  private stream(c: AppContext, turn: TeachingTurn) {
    return streamEvents(c, turn.events, turn.release);
  }
}

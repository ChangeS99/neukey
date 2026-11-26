import { created, ok } from "@/shared/http/response";
import type { Cradle } from "@/container/cradle";
import type { AppContext } from "@/shared/http/app-env";
import { jsonBody, uuidParam } from "@/shared/http/params";
import { createProviderDto, putWebProviderDto, replaceSlotsDto, updateProviderDto } from "./ai.dto";
import type { AiService } from "./ai.service";

export class AiController {
  private readonly service: AiService;

  constructor({ aiService }: Pick<Cradle, "aiService">) {
    this.service = aiService;
  }

  listProviders = async (c: AppContext) => ok(c, { providers: await this.service.listProviders(c.get("userId")) });

  createProvider = async (c: AppContext) =>
    created(c, { provider: await this.service.createProvider(c.get("userId"), await jsonBody(c, createProviderDto)) }, { message: "Provider added" });

  updateProvider = async (c: AppContext) =>
    ok(c, { provider: await this.service.updateProvider(c.get("userId"), uuidParam(c, "id"), await jsonBody(c, updateProviderDto)) }, { message: "Provider updated" });

  deleteProvider = async (c: AppContext) => {
    await this.service.deleteProvider(c.get("userId"), uuidParam(c, "id"));
    return c.body(null, 204);
  };

  listModels = async (c: AppContext) => ok(c, { models: await this.service.listModels(c.get("userId"), uuidParam(c, "id")) });

  listSlots = async (c: AppContext) => ok(c, { slots: await this.service.listSlots(c.get("userId")) });

  replaceSlots = async (c: AppContext) =>
    ok(c, { slots: await this.service.replaceSlots(c.get("userId"), await jsonBody(c, replaceSlotsDto)) }, { message: "AI slots saved" });

  getWebProvider = async (c: AppContext) => ok(c, { provider: await this.service.getWebProvider(c.get("userId")) });

  putWebProvider = async (c: AppContext) =>
    ok(c, { provider: await this.service.putWebProvider(c.get("userId"), await jsonBody(c, putWebProviderDto)) }, { message: "Web search saved" });

  deleteWebProvider = async (c: AppContext) => {
    await this.service.deleteWebProvider(c.get("userId"));
    return c.body(null, 204);
  };
}

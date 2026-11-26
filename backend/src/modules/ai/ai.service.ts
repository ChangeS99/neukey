import type { Env } from "@/config/env";
import type { Cradle } from "@/container/cradle";
import type { SecretBox } from "@/shared/crypto/secret-box";
import { BadRequestError, NotFoundError } from "@/shared/errors";
import { providerFailure } from "@/shared/llm/provider-errors";
import { listProviderModels, type AiProviderKind, type ProviderSpec } from "@/shared/llm/provider-models";
import type { LlmError } from "@/shared/llm/llm-client";
import { createWebTools, WEB_PROVIDER_CAN_READ, type WebProviderKind } from "@/shared/web/web-providers";
import { WebToolsError, type WebToolsErrorCode } from "@/shared/web/web-tools";
import type {
  AiModel,
  AiProvider,
  AiSlot,
  CreateProviderDto,
  PutWebProviderDto,
  ReplaceSlotsDto,
  UpdateProviderDto,
  WebProvider,
} from "./ai.dto";
import { AiProviderRejectedError, WebProviderRejectedError } from "./ai.errors";
import type { AiProviderRecord, AiRepository, WebProviderRecord } from "./ai.repository";

/** A cheap query that checks a web search key. */
const CHECK_QUERY = "weather";

export class AiService {
  private readonly repo: AiRepository;
  private readonly box: SecretBox;
  private readonly env: Env;

  constructor({ aiRepository, secretBox, env }: Pick<Cradle, "aiRepository" | "secretBox" | "env">) {
    this.repo = aiRepository;
    this.box = secretBox;
    this.env = env;
  }

  async listProviders(userId: string): Promise<AiProvider[]> {
    return (await this.repo.listProviders(userId)).map(toProvider);
  }

  async createProvider(userId: string, input: CreateProviderDto): Promise<AiProvider> {
    const baseUrl = normalizeBaseUrl(input.kind, input.baseUrl ?? null);
    await this.fetchModels({ kind: input.kind, apiKey: input.apiKey, baseUrl });
    const row = await this.repo.insertProvider({
      userId,
      kind: input.kind,
      label: input.label,
      baseUrl,
      keyCiphertext: await this.box.seal(input.apiKey),
      keyHint: keyHint(input.apiKey),
    });
    return toProvider(row);
  }

  async updateProvider(userId: string, id: string, input: UpdateProviderDto): Promise<AiProvider> {
    const current = await this.require(userId, id);
    const baseUrl = input.baseUrl === undefined ? current.baseUrl : normalizeBaseUrl(current.kind, input.baseUrl);
    const apiKey = input.apiKey ?? (await this.box.open(current.keyCiphertext));
    if (input.apiKey !== undefined || baseUrl !== current.baseUrl) {
      await this.fetchModels({ kind: current.kind, apiKey, baseUrl });
    }
    const row = await this.repo.updateProvider(userId, id, {
      label: input.label ?? current.label,
      baseUrl,
      keyCiphertext: input.apiKey === undefined ? current.keyCiphertext : await this.box.seal(input.apiKey),
      keyHint: input.apiKey === undefined ? current.keyHint : keyHint(input.apiKey),
    });
    if (!row) throw new NotFoundError("Provider");
    return toProvider(row);
  }

  async deleteProvider(userId: string, id: string): Promise<void> {
    if (!(await this.repo.deleteProvider(userId, id))) throw new NotFoundError("Provider");
  }

  async listModels(userId: string, id: string): Promise<AiModel[]> {
    const provider = await this.require(userId, id);
    const spec = await this.specOf(provider);
    return this.fetchModels(spec);
  }

  listSlots(userId: string): Promise<AiSlot[]> {
    return this.repo.listSlots(userId);
  }

  async replaceSlots(userId: string, input: ReplaceSlotsDto): Promise<AiSlot[]> {
    const known = new Set((await this.repo.listProviders(userId)).map((p) => p.id));
    for (const slot of input.slots) {
      if (!known.has(slot.providerId)) throw new NotFoundError("Provider");
    }
    await this.repo.replaceSlots(userId, input.slots);
    return this.repo.listSlots(userId);
  }

  async getWebProvider(userId: string): Promise<WebProvider | null> {
    const row = await this.repo.getWebProvider(userId);
    return row ? toWebProvider(row) : null;
  }

  /** Checks the key with one search before saving it. A refusal becomes a `web_provider_rejected` error. */
  async putWebProvider(userId: string, input: PutWebProviderDto): Promise<WebProvider> {
    await this.checkWebKey(input.kind, input.apiKey);
    const row = await this.repo.upsertWebProvider(userId, {
      kind: input.kind,
      keyCiphertext: await this.box.seal(input.apiKey),
      keyHint: keyHint(input.apiKey),
    });
    return toWebProvider(row);
  }

  async deleteWebProvider(userId: string): Promise<void> {
    await this.repo.deleteWebProvider(userId);
  }

  private async require(userId: string, id: string): Promise<AiProviderRecord> {
    const provider = await this.repo.findProvider(userId, id);
    if (!provider) throw new NotFoundError("Provider");
    return provider;
  }

  private async specOf(provider: AiProviderRecord): Promise<ProviderSpec> {
    return { kind: provider.kind, apiKey: await this.box.open(provider.keyCiphertext), baseUrl: provider.baseUrl };
  }

  /** Lists the provider's models; a refusal becomes an `ai_provider_rejected` error with a safe message. */
  private async fetchModels(spec: ProviderSpec): Promise<AiModel[]> {
    try {
      return await listProviderModels(spec, this.env.LLM_TIMEOUT_SECONDS);
    } catch (err) {
      const failure = providerFailure(err, spec.kind, undefined);
      throw new AiProviderRejectedError(rejectionMessage(failure?.code ?? "unknown", spec.kind));
    }
  }

  private async checkWebKey(kind: WebProviderKind, apiKey: string): Promise<void> {
    try {
      await createWebTools(kind, apiKey).search(CHECK_QUERY);
    } catch (err) {
      if (!(err instanceof WebToolsError)) throw err;
      throw new WebProviderRejectedError(webRejectionMessage(err.code));
    }
  }
}

/** A `compatible` provider needs its base URL; the other kinds have none. */
function normalizeBaseUrl(kind: AiProviderKind, baseUrl: string | null): string | null {
  if (kind !== "compatible") return null;
  if (!baseUrl) throw new BadRequestError("A base URL is required for this provider");
  return baseUrl;
}

function keyHint(apiKey: string): string {
  return `…${apiKey.slice(-4)}`;
}

function webRejectionMessage(code: WebToolsErrorCode): string {
  switch (code) {
    case "auth":
      return "The key was rejected";
    case "credits":
      return "This key is out of credits";
    case "rate_limited":
    case "busy":
      return "The provider is busy, try again later";
    case "timeout":
      return "The provider took too long to answer";
    case "network":
      return "Could not reach the provider";
    default:
      return "The provider did not accept the key";
  }
}

function rejectionMessage(code: LlmError["code"], kind: AiProviderKind): string {
  switch (code) {
    case "auth":
      return "The key was rejected";
    case "billing":
      return "The account has no balance left";
    case "model":
      return "The provider has no models for this key";
    case "busy":
      return "The provider is busy, try again later";
    case "timeout":
      return "The provider took too long to answer";
    case "network":
      return kind === "compatible" ? "Could not reach that URL" : "Could not reach the provider";
    default:
      return "The provider did not accept the key";
  }
}

function toProvider(row: AiProviderRecord): AiProvider {
  return {
    id: row.id,
    kind: row.kind,
    label: row.label,
    baseUrl: row.baseUrl,
    keyHint: row.keyHint,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toWebProvider(row: WebProviderRecord): WebProvider {
  return {
    kind: row.kind,
    keyHint: row.keyHint,
    canRead: WEB_PROVIDER_CAN_READ[row.kind],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

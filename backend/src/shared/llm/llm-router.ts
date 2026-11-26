import type { Env } from "@/config/env";
import type { Cradle } from "@/container/cradle";
import type { WorkspaceAdmin } from "@/modules/auth/workspace-admin";
import type { AiRepository } from "@/modules/ai/ai.repository";
import type { SecretBox } from "@/shared/crypto/secret-box";
import { LlmError, llmErrorMessage, operationOf, type LlmClient, type LlmRequest } from "./llm-client";
import { createProviderClient, type ProviderSpec } from "./provider-models";

/** Clients kept at once. Each holds a decrypted key, so the cache stays small. */
const MAX_CACHED_CLIENTS = 100;

/**
 * Answers each call with the workspace's provider, set up by the admin. The slot for the call's operation is used, else the
 * `default` slot; with neither, the call fails with a `setup` error.
 */
export class UserLlmRouter implements LlmClient {
  private readonly env: Env;
  private readonly repo: AiRepository;
  private readonly box: SecretBox;
  private readonly admin: Pick<WorkspaceAdmin, "id">;
  private readonly clients = new Map<string, LlmClient>();

  constructor({ env, aiRepository, secretBox, workspaceAdmin }: Pick<Cradle, "env" | "aiRepository" | "secretBox" | "workspaceAdmin">) {
    this.env = env;
    this.admin = workspaceAdmin;
    this.repo = aiRepository;
    this.box = secretBox;
  }

  async *stream(request: LlmRequest): AsyncIterable<string> {
    const client = await this.clientFor((await this.admin.id()) ?? request.userId, operationOf(request));
    yield* client.stream(request);
  }

  private async clientFor(userId: string, operation: Parameters<AiRepository["findSlot"]>[1]): Promise<LlmClient> {
    const target = (await this.repo.findSlot(userId, operation)) ?? (await this.repo.findSlot(userId, "default"));
    if (!target) throw new LlmError("setup", llmErrorMessage.setup);

    const { provider, model } = target;
    // A changed provider (new key, new URL) has a new updatedAt, so it gets a fresh client.
    const cacheKey = `${provider.id}|${provider.updatedAt.getTime()}|${model}`;
    const cached = this.clients.get(cacheKey);
    if (cached) return cached;

    const spec: ProviderSpec = { kind: provider.kind, apiKey: await this.box.open(provider.keyCiphertext), baseUrl: provider.baseUrl };
    const client = createProviderClient(spec, model, {
      maxTokens: this.env.LLM_MAX_TOKENS,
      timeoutSeconds: this.env.LLM_TIMEOUT_SECONDS,
    });
    if (this.clients.size >= MAX_CACHED_CLIENTS) {
      const oldest = this.clients.keys().next().value;
      if (oldest !== undefined) this.clients.delete(oldest);
    }
    this.clients.set(cacheKey, client);
    return client;
  }
}

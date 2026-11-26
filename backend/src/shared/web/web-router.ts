import type { Env } from "@/config/env";
import type { Cradle } from "@/container/cradle";
import type { WorkspaceAdmin } from "@/modules/auth/workspace-admin";
import type { AiRepository } from "@/modules/ai/ai.repository";
import type { SecretBox } from "@/shared/crypto/secret-box";
import { MockWebTools } from "./mock.web-tools";
import { createWebTools } from "./web-providers";
import { NoWebTools, type WebTools } from "./web-tools";

/** Clients kept at once. Each holds a decrypted key, so the cache stays small. */
const MAX_CACHED_CLIENTS = 100;

/**
 * Gives every user the web tools for the provider the admin configured. Without one, everyone gets the fallback: canned
 * results when the server runs with `LLM_PROVIDER=mock`, otherwise tools that report `not_configured`.
 */
export class UserWebTools {
  private readonly env: Env;
  private readonly repo: AiRepository;
  private readonly box: SecretBox;
  private readonly admin: Pick<WorkspaceAdmin, "id">;
  private readonly clients = new Map<string, WebTools>();
  private readonly fallback: WebTools;

  constructor({ env, aiRepository, secretBox, workspaceAdmin }: Pick<Cradle, "env" | "aiRepository" | "secretBox" | "workspaceAdmin">) {
    this.env = env;
    this.admin = workspaceAdmin;
    this.repo = aiRepository;
    this.box = secretBox;
    this.fallback = env.LLM_PROVIDER === "mock" ? new MockWebTools() : new NoWebTools();
  }

  async forUser(userId: string): Promise<WebTools> {
    const ownerId = (await this.admin.id()) ?? userId;
    const record = await this.repo.getWebProvider(ownerId);
    if (!record) return this.fallback;

    // A changed key has a new updatedAt, so it gets a fresh client.
    const cacheKey = `${ownerId}|${record.updatedAt.getTime()}`;
    const cached = this.clients.get(cacheKey);
    if (cached) return cached;

    const client = createWebTools(record.kind, await this.box.open(record.keyCiphertext));
    if (this.clients.size >= MAX_CACHED_CLIENTS) {
      const oldest = this.clients.keys().next().value;
      if (oldest !== undefined) this.clients.delete(oldest);
    }
    this.clients.set(cacheKey, client);
    return client;
  }
}

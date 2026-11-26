import type { AiOperation } from "@/shared/llm/llm-client";
import type { AiProviderKind } from "@/shared/llm/provider-models";
import type { WebProviderKind } from "@/shared/web/web-providers";
import type { AiSlot } from "./ai.dto";

export type AiProviderRecord = {
  id: string;
  userId: string;
  kind: AiProviderKind;
  label: string;
  baseUrl: string | null;
  keyCiphertext: string;
  keyHint: string;
  createdAt: Date;
  updatedAt: Date;
};

export type WebProviderRecord = {
  userId: string;
  kind: WebProviderKind;
  keyCiphertext: string;
  keyHint: string;
  createdAt: Date;
  updatedAt: Date;
};

export interface AiRepository {
  /** The user's providers, oldest first. */
  listProviders(userId: string): Promise<AiProviderRecord[]>;
  findProvider(userId: string, id: string): Promise<AiProviderRecord | null>;
  insertProvider(input: Omit<AiProviderRecord, "id" | "createdAt" | "updatedAt">): Promise<AiProviderRecord>;
  /** Replaces the editable fields and bumps `updatedAt`; null when the provider is not the user's. */
  updateProvider(
    userId: string,
    id: string,
    patch: Pick<AiProviderRecord, "label" | "baseUrl" | "keyCiphertext" | "keyHint">,
  ): Promise<AiProviderRecord | null>;
  /** Returns false when nothing matched. Slots using the provider are removed by the database. */
  deleteProvider(userId: string, id: string): Promise<boolean>;
  listSlots(userId: string): Promise<AiSlot[]>;
  /** The slot for one operation together with its provider; null when the operation has no slot. */
  findSlot(userId: string, operation: AiOperation): Promise<{ model: string; provider: AiProviderRecord } | null>;
  /** Replaces all of the user's slots in one transaction. */
  replaceSlots(userId: string, slots: AiSlot[]): Promise<void>;
  getWebProvider(userId: string): Promise<WebProviderRecord | null>;
  /** Inserts the user's web search provider or replaces it, and bumps `updatedAt`. */
  upsertWebProvider(
    userId: string,
    input: Pick<WebProviderRecord, "kind" | "keyCiphertext" | "keyHint">,
  ): Promise<WebProviderRecord>;
  /** Returns false when the user had no provider. */
  deleteWebProvider(userId: string): Promise<boolean>;
}

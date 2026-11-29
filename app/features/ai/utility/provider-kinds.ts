import type { AiProviderKind } from "@/lib/api";

export type ProviderKindInfo = { value: AiProviderKind; label: string; hint: string };

export const PROVIDER_KINDS: readonly ProviderKindInfo[] = [
  { value: "openai", label: "OpenAI", hint: "Models from api.openai.com" },
  { value: "anthropic", label: "Anthropic (Claude)", hint: "Claude models from api.anthropic.com" },
  { value: "gemini", label: "Google Gemini", hint: "Gemini models from Google AI Studio" },
  { value: "opencode", label: "OpenCode Zen", hint: "Models from opencode.ai/zen/v1" },
  { value: "opencode_go", label: "OpenCode Go", hint: "Models from opencode.ai/zen/go/v1" },
  {
    value: "compatible",
    label: "OpenAI-compatible",
    hint: "River, OpenRouter, Ollama, LM Studio, Groq… — needs a base URL",
  },
];

export function providerKindLabel(kind: AiProviderKind): string {
  return PROVIDER_KINDS.find((k) => k.value === kind)?.label ?? kind;
}

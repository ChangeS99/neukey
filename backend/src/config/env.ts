import { z } from "zod";

const schema = z.object({
  PORT: z.coerce.number().int().default(4000),
  DATABASE_URL: z.string().min(1),
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().positive().default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(30),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),
  /** Set to "false" or "0" to disable new user registrations on public self-hosted instances. */
  ALLOW_SIGNUPS: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false" && v !== "0"),
  /** `user` routes each call to the provider the user configured. `mock` answers every call with canned replies. */
  LLM_PROVIDER: z.enum(["user", "mock"]).default("user"),
  /** Encrypts the users' provider keys at rest. Generate with: openssl rand -base64 48 */
  AI_KEY_SECRET: z.string().min(32, "AI_KEY_SECRET must be at least 32 characters"),
  LLM_MAX_TOKENS: z.coerce.number().int().positive().default(2048),
  LLM_TIMEOUT_SECONDS: z.coerce.number().int().positive().default(120),
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const parsed = schema.safeParse(source);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n")}`);
  }
  return parsed.data;
}

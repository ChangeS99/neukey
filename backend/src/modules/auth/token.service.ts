import { createHash, randomBytes } from "node:crypto";
import { sign, verify } from "hono/jwt";
import type { Cradle } from "@/container/cradle";
import type { Env } from "@/config/env";
import { UnauthorizedError } from "@/shared/errors";

const ALG = "HS256";

/** Access tokens are short-lived signed JWTs; refresh tokens are opaque random strings. */
export class TokenService {
  private readonly env: Env;

  constructor({ env }: Pick<Cradle, "env">) {
    this.env = env;
  }

  get accessTtlSeconds() {
    return this.env.ACCESS_TOKEN_TTL_SECONDS;
  }

  signAccessToken(userId: string, familyId?: string): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    return sign(
      { sub: userId, ...(familyId ? { sid: familyId } : {}), iat: now, exp: now + this.env.ACCESS_TOKEN_TTL_SECONDS },
      this.env.JWT_SECRET,
      ALG,
    );
  }

  async verifyAccessToken(token: string): Promise<{ userId: string; familyId?: string }> {
    try {
      const payload = await verify(token, this.env.JWT_SECRET, ALG);
      if (typeof payload.sub !== "string") throw new Error("missing sub");
      const familyId = typeof payload.sid === "string" ? payload.sid : undefined;
      return { userId: payload.sub, familyId };
    } catch {
      throw new UnauthorizedError("Invalid or expired access token");
    }
  }

  newRefreshToken(): { token: string; hash: string; expiresAt: Date } {
    const token = randomBytes(48).toString("base64url");
    const expiresAt = new Date(Date.now() + this.env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
    return { token, hash: TokenService.hash(token), expiresAt };
  }

  static hash(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }
}

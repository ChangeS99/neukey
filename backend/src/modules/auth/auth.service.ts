import type { Cradle } from "@/container/cradle";
import type { Env } from "@/config/env";
import {
  BadRequestError,
  EmailTakenError,
  ForbiddenError,
  InvalidCredentialsError,
  InvalidRefreshTokenError,
  NotFoundError,
  UnauthorizedError,
} from "@/shared/errors";
import type { AuthRepository } from "./auth.repository";
import type { ActiveSession, AuthResult, ChangePasswordDto, CredentialsDto, SessionMetadata, UpdatePreferencesDto, User } from "./auth.dto";
import { TokenService } from "./token.service";

const EMPTY_META: SessionMetadata = { userAgent: null, ipAddress: null };

// Verified when the email is unknown, so "no such user" and "wrong password" take similar time.
const DUMMY_HASH = Bun.password.hashSync("not-a-real-password");

export class AuthService {
  private readonly repo: AuthRepository;
  private readonly tokens: TokenService;
  private readonly env: Env;

  constructor({ authRepository, tokenService, env }: Pick<Cradle, "authRepository" | "tokenService" | "env">) {
    this.repo = authRepository;
    this.tokens = tokenService;
    this.env = env;
  }

  async register(input: CredentialsDto, meta: SessionMetadata = EMPTY_META): Promise<AuthResult> {
    if (!this.env.ALLOW_SIGNUPS) throw new ForbiddenError("New sign-ups are disabled");
    const passwordHash = await Bun.password.hash(input.password);
    const user = await this.repo.createUser({ email: input.email, passwordHash });
    if (!user) throw new EmailTakenError();
    return this.issue(user, crypto.randomUUID(), meta, new Date());
  }

  async login(input: CredentialsDto, meta: SessionMetadata = EMPTY_META): Promise<AuthResult> {
    const found = await this.repo.findUserByEmail(input.email);
    const ok = await Bun.password.verify(input.password, found?.passwordHash ?? DUMMY_HASH);
    if (!found || !ok) throw new InvalidCredentialsError();
    const { passwordHash: _omit, ...user } = found;
    return this.issue(user, crypto.randomUUID(), meta, new Date());
  }

  /** Rotates the refresh token. Reusing an already-used token revokes the whole family. */
  async refresh(refreshToken: string, meta: SessionMetadata = EMPTY_META): Promise<AuthResult> {
    const record = await this.repo.findRefreshToken(TokenService.hash(refreshToken));
    if (!record) throw new InvalidRefreshTokenError();
    if (record.usedAt || record.revokedAt) {
      await this.repo.revokeFamily(record.familyId);
      throw new InvalidRefreshTokenError("Refresh token was already used; please sign in again");
    }
    if (record.expiresAt.getTime() <= Date.now()) throw new InvalidRefreshTokenError("Refresh token expired");
    if (!(await this.repo.markRefreshTokenUsed(record.id))) {
      await this.repo.revokeFamily(record.familyId);
      throw new InvalidRefreshTokenError("Refresh token was already used; please sign in again");
    }
    const user = await this.repo.findUserById(record.userId);
    if (!user) throw new UnauthorizedError("Account no longer exists");
    return this.issue(
      user,
      record.familyId,
      {
        userAgent: meta.userAgent ?? record.userAgent,
        ipAddress: meta.ipAddress ?? record.ipAddress,
      },
      record.sessionCreatedAt,
    );
  }

  /** Revokes the session the refresh token belongs to. Unknown tokens are ignored. */
  async logout(refreshToken: string): Promise<void> {
    const record = await this.repo.findRefreshToken(TokenService.hash(refreshToken));
    if (record) await this.repo.revokeFamily(record.familyId);
  }

  /** Signs the user out of every session. */
  async logoutAll(userId: string): Promise<void> {
    await this.repo.revokeAllForUser(userId);
  }

  /**
   * Changes the password and signs the user out of every other session.
   * The caller's current session (identified by its refresh token) stays signed in.
   */
  async changePassword(userId: string, input: ChangePasswordDto): Promise<void> {
    const user = await this.repo.findUserWithHashById(userId);
    if (!user) throw new UnauthorizedError("Account no longer exists");
    if (!(await Bun.password.verify(input.currentPassword, user.passwordHash))) throw new InvalidCredentialsError();

    const lowerEmail = user.email.toLowerCase();
    if (input.newPassword.toLowerCase() === lowerEmail) {
      throw new BadRequestError("Password must not be the same as the email");
    }
    if (input.newPassword === input.currentPassword) {
      throw new BadRequestError("New password must be different from the current password");
    }

    await this.repo.updatePasswordHash(userId, await Bun.password.hash(input.newPassword));

    const current = await this.repo.findRefreshToken(TokenService.hash(input.refreshToken));
    if (current && current.userId === userId) {
      await this.repo.revokeAllExceptFamily(userId, current.familyId);
    } else {
      await this.repo.revokeAllForUser(userId);
    }
  }

  async me(userId: string): Promise<User> {
    const user = await this.repo.findUserById(userId);
    if (!user) throw new UnauthorizedError("Account no longer exists");
    return user;
  }

  async updatePreferences(userId: string, input: UpdatePreferencesDto): Promise<User> {
    const user = await this.repo.updatePreferences(userId, input);
    if (!user) throw new UnauthorizedError("Account no longer exists");
    return user;
  }

  async listSessions(userId: string, currentFamilyId?: string): Promise<ActiveSession[]> {
    const rows = await this.repo.listActiveSessions(userId);
    return rows.map((row) => ({
      id: row.familyId,
      userAgent: row.userAgent,
      ipAddress: row.ipAddress,
      createdAt: row.sessionCreatedAt,
      lastActiveAt: row.lastActiveAt,
      expiresAt: row.expiresAt,
      isCurrent: currentFamilyId !== undefined && row.familyId === currentFamilyId,
    }));
  }

  async revokeSession(userId: string, familyId: string): Promise<void> {
    const revoked = await this.repo.revokeUserFamily(userId, familyId);
    if (!revoked) throw new NotFoundError("Session not found");
  }

  private async issue(
    user: User,
    familyId: string,
    meta: SessionMetadata,
    sessionCreatedAt: Date,
  ): Promise<AuthResult> {
    const refresh = this.tokens.newRefreshToken();
    await this.repo.insertRefreshToken({
      userId: user.id,
      familyId,
      tokenHash: refresh.hash,
      expiresAt: refresh.expiresAt,
      sessionCreatedAt,
      userAgent: meta.userAgent,
      ipAddress: meta.ipAddress,
    });
    return {
      user,
      accessToken: await this.tokens.signAccessToken(user.id, familyId),
      refreshToken: refresh.token,
      expiresIn: this.tokens.accessTtlSeconds,
    };
  }
}

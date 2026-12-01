import { and, desc, eq, gt, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/database/client";
import type { Cradle } from "@/container/cradle";
import type { ActiveSessionRow, AuthRepository } from "./auth.repository";
import type { RefreshTokenRecord, SessionMetadata, User, UserWithHash } from "./auth.dto";
import { refreshTokens, users } from "./auth.schema";

export class DrizzleAuthRepository implements AuthRepository {
  private readonly db: Database;

  constructor({ db }: Pick<Cradle, "db">) {
    this.db = db;
  }

  async findUserByEmail(email: string): Promise<UserWithHash | null> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email));
    return row ?? null;
  }

  async findUserWithHashById(id: string): Promise<UserWithHash | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ?? null;
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, userId));
  }

  async findUserById(id: string): Promise<User | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        isAdmin: users.isAdmin,
        dailyNewCardGoal: users.dailyNewCardGoal,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id));
    return row ?? null;
  }

  async getDailyNewCardGoal(userId: string): Promise<number | null> {
    const [row] = await this.db
      .select({ dailyNewCardGoal: users.dailyNewCardGoal })
      .from(users)
      .where(eq(users.id, userId));
    return row?.dailyNewCardGoal ?? null;
  }

  async updatePreferences(userId: string, input: { dailyNewCardGoal: number | null }): Promise<User | null> {
    const [row] = await this.db
      .update(users)
      .set({ dailyNewCardGoal: input.dailyNewCardGoal })
      .where(eq(users.id, userId))
      .returning({
        id: users.id,
        email: users.email,
        isAdmin: users.isAdmin,
        dailyNewCardGoal: users.dailyNewCardGoal,
        createdAt: users.createdAt,
      });
    return row ?? null;
  }

  /** The first user ever created becomes the admin. The lock keeps two first sign-ups from both becoming admin. */
  async createUser(input: { email: string; passwordHash: string }): Promise<User | null> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('users:first-admin'))`);
      const [existing] = await tx.select({ id: users.id }).from(users).limit(1);
      const [row] = await tx
        .insert(users)
        .values({ ...input, isAdmin: !existing })
        .onConflictDoNothing({ target: users.email })
        .returning({
          id: users.id,
          email: users.email,
          isAdmin: users.isAdmin,
          dailyNewCardGoal: users.dailyNewCardGoal,
          createdAt: users.createdAt,
        });
      return row ?? null;
    });
  }

  async findAdminId(): Promise<string | null> {
    const [row] = await this.db.select({ id: users.id }).from(users).where(eq(users.isAdmin, true)).limit(1);
    return row?.id ?? null;
  }

  async insertRefreshToken(
    input: { userId: string; familyId: string; tokenHash: string; expiresAt: Date; sessionCreatedAt: Date } & SessionMetadata,
  ) {
    await this.db.insert(refreshTokens).values(input);
  }

  async findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null> {
    const [row] = await this.db
      .select({
        id: refreshTokens.id,
        userId: refreshTokens.userId,
        familyId: refreshTokens.familyId,
        userAgent: refreshTokens.userAgent,
        ipAddress: refreshTokens.ipAddress,
        sessionCreatedAt: refreshTokens.sessionCreatedAt,
        expiresAt: refreshTokens.expiresAt,
        usedAt: refreshTokens.usedAt,
        revokedAt: refreshTokens.revokedAt,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash));
    return row ?? null;
  }

  async markRefreshTokenUsed(id: string): Promise<boolean> {
    const rows = await this.db
      .update(refreshTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.usedAt), isNull(refreshTokens.revokedAt)))
      .returning({ id: refreshTokens.id });
    return rows.length === 1;
  }

  async listActiveSessions(userId: string): Promise<ActiveSessionRow[]> {
    return this.db
      .select({
        familyId: refreshTokens.familyId,
        userAgent: refreshTokens.userAgent,
        ipAddress: refreshTokens.ipAddress,
        sessionCreatedAt: refreshTokens.sessionCreatedAt,
        lastActiveAt: refreshTokens.createdAt,
        expiresAt: refreshTokens.expiresAt,
      })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.userId, userId),
          isNull(refreshTokens.usedAt),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, new Date()),
        ),
      )
      .orderBy(desc(refreshTokens.createdAt));
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }

  async revokeUserFamily(userId: string, familyId: string): Promise<boolean> {
    const rows = await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.userId, userId), eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)),
      )
      .returning({ id: refreshTokens.id });
    return rows.length > 0;
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllExceptFamily(userId: string, familyId: string): Promise<void> {
    await this.db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(
        and(eq(refreshTokens.userId, userId), ne(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)),
      );
  }
}

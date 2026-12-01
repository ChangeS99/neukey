import type { RefreshTokenRecord, SessionMetadata, User, UserWithHash } from "./auth.dto";

export type ActiveSessionRow = {
  familyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  sessionCreatedAt: Date;
  lastActiveAt: Date;
  expiresAt: Date;
};

export interface AuthRepository {
  findUserByEmail(email: string): Promise<UserWithHash | null>;
  findUserById(id: string): Promise<User | null>;
  findUserWithHashById(id: string): Promise<UserWithHash | null>;
  /** Returns null when the email is already taken. */
  createUser(input: { email: string; passwordHash: string }): Promise<User | null>;
  /** The admin's id, or null before anyone has signed up. */
  findAdminId(): Promise<string | null>;
  updatePasswordHash(userId: string, passwordHash: string): Promise<void>;
  getDailyNewCardGoal(userId: string): Promise<number | null>;
  updatePreferences(userId: string, input: { dailyNewCardGoal: number | null }): Promise<User | null>;

  insertRefreshToken(
    input: { userId: string; familyId: string; tokenHash: string; expiresAt: Date; sessionCreatedAt: Date } & SessionMetadata,
  ): Promise<void>;
  findRefreshToken(tokenHash: string): Promise<RefreshTokenRecord | null>;
  /** Marks a token used. Returns false if it was already used or revoked (so only one caller wins). */
  markRefreshTokenUsed(id: string): Promise<boolean>;
  /** Lists active (un-used, un-revoked, non-expired) sessions for a user, newest activity first. */
  listActiveSessions(userId: string): Promise<ActiveSessionRow[]>;
  revokeFamily(familyId: string): Promise<void>;
  /** Revokes a single session family owned by the user; returns false if none were active. */
  revokeUserFamily(userId: string, familyId: string): Promise<boolean>;
  /** Revokes every active refresh token the user has. */
  revokeAllForUser(userId: string): Promise<void>;
  /** Revokes every active refresh token the user has, except those in the given family. */
  revokeAllExceptFamily(userId: string, familyId: string): Promise<void>;
}

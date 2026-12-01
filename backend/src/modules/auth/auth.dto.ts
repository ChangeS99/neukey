import { z } from "zod";

export const credentialsDto = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(200),
});
export type CredentialsDto = z.infer<typeof credentialsDto>;

/** Sign-up also rejects a password equal to the email (login must not, or such accounts could never sign in). */
export const registerDto = credentialsDto.refine((input) => input.password.toLowerCase() !== input.email, {
  message: "Password must not be the same as the email",
  path: ["password"],
});

export const refreshDto = z.object({ refreshToken: z.string().min(1) });
export type RefreshDto = z.infer<typeof refreshDto>;

export const changePasswordDto = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
  /** The caller's current refresh token, so that session stays signed in. */
  refreshToken: z.string().min(1),
});
export type ChangePasswordDto = z.infer<typeof changePasswordDto>;

export const updatePreferencesDto = z.object({
  dailyNewCardGoal: z.number().int().min(1).max(500).nullable(),
});
export type UpdatePreferencesDto = z.infer<typeof updatePreferencesDto>;

export type User = { id: string; email: string; isAdmin: boolean; dailyNewCardGoal: number | null; createdAt: Date };
export type UserWithHash = User & { passwordHash: string };

export type SessionMetadata = {
  userAgent: string | null;
  ipAddress: string | null;
};

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  familyId: string;
  userAgent: string | null;
  ipAddress: string | null;
  sessionCreatedAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  revokedAt: Date | null;
};

export type ActiveSession = {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: Date;
  lastActiveAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
};

export type AuthResult = {
  user: User;
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
};

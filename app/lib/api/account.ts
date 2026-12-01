import { unwrap } from "./envelope";
import { api } from "./client";
import type { ApiUser } from "./auth";

export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
  refreshToken: string;
};

export type ActiveSession = {
  id: string;
  userAgent: string | null;
  ipAddress: string | null;
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  isCurrent: boolean;
};

/** Signed-in account calls. All of them carry the Bearer token. */
export const accountApi = {
  me: () => unwrap<ApiUser>(api.get("auth/me")),
  sessions: () => unwrap<ActiveSession[]>(api.get("auth/sessions")),
  revokeSession: (id: string) => unwrap<null>(api.delete(`auth/sessions/${id}`)),
  logoutAll: () => unwrap<null>(api.post("auth/logout-all")),
  changePassword: (input: ChangePasswordInput) => unwrap<null>(api.post("auth/change-password", { json: input })),
  updatePreferences: (input: { dailyNewCardGoal: number | null }) =>
    unwrap<ApiUser>(api.patch("auth/preferences", { json: input })),
};

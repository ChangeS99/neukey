import ky from "ky";
import { useSessionStore, type Session } from "../stores/session";
import { API_PREFIX } from "./config";
import { unwrap } from "./envelope";

export type ApiUser = {
  id: string;
  email: string;
  isAdmin: boolean;
  dailyNewCardGoal: number | null;
  createdAt: string;
};

export type AuthResponse = {
  user: ApiUser;
  accessToken: string;
  refreshToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
};

// Auth calls use plain ky: they must not carry the access token or trigger a refresh.
export const authApi = {
  login: (email: string, password: string) =>
    unwrap<AuthResponse>(ky.post(`${API_PREFIX}/auth/login`, { json: { email, password }, retry: 0 })),
  register: (email: string, password: string) =>
    unwrap<AuthResponse>(ky.post(`${API_PREFIX}/auth/register`, { json: { email, password }, retry: 0 })),
  refresh: (refreshToken: string) =>
    unwrap<AuthResponse>(ky.post(`${API_PREFIX}/auth/refresh`, { json: { refreshToken }, retry: 0 })),
  logout: (refreshToken: string) => ky.post(`${API_PREFIX}/auth/logout`, { json: { refreshToken }, retry: 0 }),
};

/** Builds the stored session from an auth response, stamping when the access token expires. */
export function toSession(res: AuthResponse): Session {
  return {
    user: res.user,
    accessToken: res.accessToken,
    refreshToken: res.refreshToken,
    expiresAt: Date.now() + res.expiresIn * 1000,
  };
}

export async function signIn(mode: "login" | "register", email: string, password: string) {
  useSessionStore.getState().setSession(toSession(await authApi[mode](email, password)));
}

export async function signOut() {
  const session = useSessionStore.getState().session;
  useSessionStore.getState().setSession(null);
  if (session) await authApi.logout(session.refreshToken).catch(() => {});
}

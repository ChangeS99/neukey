import { create } from "zustand";

/** `isAdmin` is missing on sessions stored before it existed, until the next check of the stored user. */
export type SessionUser = { id: string; email: string; isAdmin?: boolean; dailyNewCardGoal?: number | null };
export type Session = {
  user: SessionUser;
  accessToken: string;
  refreshToken: string;
  /** Access token expiry, epoch ms. */
  expiresAt: number;
};

const KEY = "neukey.session";

function load(): Session | null {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function save(session: Session | null) {
  try {
    if (session) localStorage.setItem(KEY, JSON.stringify(session));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be blocked; the session then lasts until the page closes.
  }
}

type SessionState = {
  session: Session | null;
  setSession: (session: Session | null) => void;
};

/** Signed-in user and tokens, kept in localStorage so a reload stays signed in. */
export const useSessionStore = create<SessionState>((set) => ({
  session: load(),
  setSession: (session) => {
    save(session);
    set({ session });
  },
}));

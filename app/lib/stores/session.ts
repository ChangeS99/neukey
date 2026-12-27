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

/** Result of reading localStorage: `ok: false` means storage is unavailable, not that the user signed out. */
export type StoredSession = { ok: true; session: Session | null } | { ok: false };

/** Reads the latest session from localStorage so other tabs' rotations and sign-outs are seen. */
export function readStoredSession(): StoredSession {
  try {
    if (typeof localStorage === "undefined") return { ok: false };
    const raw = localStorage.getItem(KEY);
    return { ok: true, session: raw ? (JSON.parse(raw) as Session) : null };
  } catch {
    return { ok: false };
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
  /** Updates this tab from another tab's stored session without writing back. */
  syncSession: (session: Session | null) => void;
};

const initial = readStoredSession();

/** Signed-in user and tokens, kept in localStorage so a reload stays signed in. */
export const useSessionStore = create<SessionState>((set) => ({
  session: initial.ok ? initial.session : null,
  setSession: (session) => {
    save(session);
    set({ session });
  },
  syncSession: (session) => set({ session }),
}));

// Keep every open tab on the same session: another tab's refresh, sign-in or sign-out updates this one too.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY && event.key !== null) return;
    let next: Session | null = null;
    if (event.newValue) {
      try {
        next = JSON.parse(event.newValue) as Session;
      } catch {
        return;
      }
    }
    useSessionStore.getState().syncSession(next);
  });
}

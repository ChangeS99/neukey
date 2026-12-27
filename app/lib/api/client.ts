import ky, { HTTPError } from "ky";
import { readStoredSession, useSessionStore } from "../stores/session";
import { authApi, toSession } from "./auth";
import { API_PREFIX } from "./config";

/** Public auth endpoints: never carry the access token and never trigger a refresh. */
const apiPrefixPath = new URL(API_PREFIX, "http://localhost").pathname.replace(/\/+$/, "");
const PUBLIC_AUTH_PATHS = new Set([
  `${apiPrefixPath}/auth/login`,
  `${apiPrefixPath}/auth/register`,
  `${apiPrefixPath}/auth/refresh`,
  `${apiPrefixPath}/auth/logout`,
]);
const isAuthPath = (url: string) => PUBLIC_AUTH_PATHS.has(new URL(url, location.origin).pathname);

const REFRESH_LOCK = "neukey.session.refresh";
let refreshing: Promise<boolean> | null = null;

async function refreshUnderLock(): Promise<boolean> {
  const current = useSessionStore.getState().session;
  if (!current) {
    const stored = readStoredSession();
    if (stored.ok && stored.session) {
      useSessionStore.getState().syncSession(stored.session);
      return true;
    }
    return false;
  }

  const stored = readStoredSession();
  if (stored.ok) {
    if (!stored.session) {
      // Another tab signed out while this tab still had the old session in memory.
      useSessionStore.getState().syncSession(null);
      return false;
    }
    if (stored.session.refreshToken !== current.refreshToken) {
      // Another tab already rotated the tokens (or signed in); adopt its session instead of reusing ours.
      useSessionStore.getState().syncSession(stored.session);
      return true;
    }
  }
  const refreshToken = current.refreshToken;

  try {
    const next = await authApi.refresh(refreshToken);
    const latest = readStoredSession();
    if (latest.ok) {
      if (!latest.session) {
        // Signed out in another tab while the refresh was in flight; don't restore it.
        useSessionStore.getState().syncSession(null);
        return false;
      }
      if (latest.session.refreshToken !== refreshToken) {
        // Another tab changed the session while this refresh was in flight; keep the newer one.
        useSessionStore.getState().syncSession(latest.session);
        return true;
      }
    }
    useSessionStore.getState().setSession(toSession(next));
    return true;
  } catch (err) {
    const latest = readStoredSession();
    if (latest.ok) {
      if (!latest.session) {
        useSessionStore.getState().syncSession(null);
        return false;
      }
      if (latest.session.refreshToken !== refreshToken) {
        useSessionStore.getState().syncSession(latest.session);
        return true;
      }
    }
    // Only an explicit rejection means the session is dead; keep it on network or server errors.
    if (err instanceof HTTPError && err.response.status === 401) {
      useSessionStore.getState().setSession(null);
    }
    return false;
  }
}

async function runRefresh(): Promise<boolean> {
  const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (locks?.request) {
    try {
      return await locks.request(REFRESH_LOCK, refreshUnderLock);
    } catch {
      // Web Locks can be unavailable (e.g. an insecure context); fall back to a per-tab refresh.
    }
  }
  return refreshUnderLock();
}

/** Trades the refresh token for a new pair. One call at a time per tab, and one tab at a time across tabs. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= runRefresh().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/** Shared HTTP client: adds the access token and refreshes it once when the server answers 401. */
export const api = ky.create({
  prefix: API_PREFIX,
  timeout: 15_000,
  retry: { limit: 2 },
  hooks: {
    beforeRequest: [
      ({ request }) => {
        const token = useSessionStore.getState().session?.accessToken;
        if (token && !isAuthPath(request.url)) request.headers.set("Authorization", `Bearer ${token}`);
      },
    ],
    afterResponse: [
      async ({ request, response }) => {
        if (response.status !== 401 || isAuthPath(request.url) || request.headers.has("x-retried")) return;
        if (!(await refreshSession())) return;
        return api(request, { headers: { "x-retried": "1" } });
      },
    ],
  },
});

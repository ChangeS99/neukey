import ky from "ky";
import { useSessionStore } from "../stores/session";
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

let refreshing: Promise<boolean> | null = null;

/** Trades the refresh token for a new pair. One call at a time, shared by concurrent 401s. */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const current = useSessionStore.getState().session;
    if (!current) return false;
    try {
      const next = await authApi.refresh(current.refreshToken);
      useSessionStore.getState().setSession(toSession(next));
      return true;
    } catch {
      useSessionStore.getState().setSession(null);
      return false;
    } finally {
      refreshing = null;
    }
  })();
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

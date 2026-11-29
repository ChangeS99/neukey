const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim();

/** Backend origin (no trailing slash). Defaults to http://localhost:4000. */
export const API_URL = (rawApiUrl || "http://localhost:4000").replace(/\/+$/, "");

/** Base prefix for all `/api/*` endpoints. */
export const API_PREFIX = `${API_URL}/api`;

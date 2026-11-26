import { useEffect } from "react";
import { refreshSession } from "@/lib/api/client";
import { useSessionStore } from "@/lib/stores/session";

/** Refresh this long before the access token expires. */
const LEAD_MS = 60_000;

/** While signed in, refreshes the access token shortly before it expires. */
export function useProactiveRefresh() {
  const hasSession = useSessionStore((s) => s.session !== null);
  // A session stored before expiresAt existed reads as already expired.
  const expiresAt = useSessionStore((s) => s.session?.expiresAt ?? 0);

  useEffect(() => {
    if (!hasSession) return;
    const delay = Math.max(0, expiresAt - LEAD_MS - Date.now());
    const timer = setTimeout(() => {
      void refreshSession();
    }, delay);
    return () => clearTimeout(timer);
  }, [hasSession, expiresAt]);
}

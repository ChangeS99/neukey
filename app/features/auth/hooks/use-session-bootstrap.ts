import { useEffect, useState } from "react";
import { accountApi } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session";

/** The first check of this page load, shared by every mount so a remount does not repeat it. */
let initialCheck: Promise<void> | null = null;

/**
 * Validates a stored session once on mount and refreshes the stored user.
 * `checking` stays true until that check ends; it is false at once when there is no session.
 */
export function useSessionBootstrap(): { checking: boolean } {
  const [checking, setChecking] = useState(() => useSessionStore.getState().session !== null && initialCheck === null);

  useEffect(() => {
    if (!useSessionStore.getState().session) {
      setChecking(false);
      return;
    }
    // A 401 needs no handling here: the client already cleared the session when refresh failed.
    // Other errors (offline, server down) keep the session as it is.
    initialCheck ??= accountApi.me().then(
      (user) => {
        const { session, setSession } = useSessionStore.getState();
        if (session && (session.user.email !== user.email || session.user.isAdmin !== user.isAdmin)) {
          setSession({ ...session, user: { ...session.user, email: user.email, isAdmin: user.isAdmin } });
        }
      },
      () => {},
    );

    let active = true;
    void initialCheck.then(() => {
      if (active) setChecking(false);
    });
    return () => {
      active = false;
    };
  }, []);

  return { checking };
}

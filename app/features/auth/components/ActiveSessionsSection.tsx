import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Laptop, LogOut, Smartphone, Tablet } from "lucide-react";
import { toast } from "sonner";
import { accountApi, errorMessage, type ActiveSession } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session";

function parseDevice(ua: string | null): { label: string; kind: "mobile" | "tablet" | "desktop" } {
  if (!ua) return { label: "Unknown device", kind: "desktop" };

  const kind = /iPad|Tablet/i.test(ua) ? "tablet" : /Mobile|Android|iPhone/i.test(ua) ? "mobile" : "desktop";

  let browser = "Browser";
  if (/Edg\//i.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
  else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) browser = "Chrome";
  else if (/Firefox\//i.test(ua)) browser = "Firefox";
  else if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";

  let os = "";
  if (/iPhone/i.test(ua)) os = "iPhone";
  else if (/iPad/i.test(ua)) os = "iPad";
  else if (/Android/i.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/i.test(ua)) os = "macOS";
  else if (/Windows/i.test(ua)) os = "Windows";
  else if (/Linux/i.test(ua)) os = "Linux";

  return { label: os ? `${browser} on ${os}` : browser, kind };
}

function formatRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function DeviceIcon({ kind }: { kind: "mobile" | "tablet" | "desktop" }) {
  if (kind === "mobile") return <Smartphone className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
  if (kind === "tablet") return <Tablet className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
  return <Laptop className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
}

/** Lists active signed-in devices for the current user and lets them revoke individual sessions. */
export function ActiveSessionsSection() {
  const qc = useQueryClient();

  const sessions = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: accountApi.sessions,
  });

  const revoke = useMutation({
    mutationFn: (session: ActiveSession) => accountApi.revokeSession(session.id),
    onSuccess: (_data, session) => {
      if (session.isCurrent) {
        useSessionStore.getState().setSession(null);
        return;
      }
      toast.success("Device signed out");
      void qc.invalidateQueries({ queryKey: ["auth", "sessions"] });
    },
    onError: async (err) => {
      toast.error(await errorMessage(err, "Could not sign out that device."));
    },
  });

  const revokeAll = useMutation({
    mutationFn: accountApi.logoutAll,
    onSuccess: () => {
      useSessionStore.getState().setSession(null);
    },
    onError: async (err) => {
      toast.error(await errorMessage(err, "Could not sign out everywhere."));
    },
  });

  const items = sessions.data ?? [];
  const busy = revoke.isPending || revokeAll.isPending;

  return (
    <div className="flex max-w-2xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Devices currently signed in to your account. Signing out a device revokes its session.
        </p>
        {items.length > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={() => revokeAll.mutate()}
            className="text-sm text-destructive hover:underline disabled:opacity-50"
          >
            {revokeAll.isPending ? "Signing out everywhere…" : "Sign out everywhere"}
          </button>
        )}
      </div>

      {sessions.isPending && <p className="py-4 text-sm text-muted-foreground">Loading devices…</p>}
      {sessions.isError && (
        <div className="flex items-center justify-between rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <span>Could not load active devices.</span>
          <button type="button" onClick={() => void sessions.refetch()} className="underline">
            Retry
          </button>
        </div>
      )}

      {!sessions.isPending && !sessions.isError && items.length === 0 && (
        <p className="py-4 text-sm text-muted-foreground">No active sessions found.</p>
      )}

      {items.length > 0 && (
        <ul className="flex flex-col gap-2">
          {items.map((session) => {
            const { label, kind } = parseDevice(session.userAgent);
            const revokingThis = revoke.isPending && revoke.variables?.id === session.id;
            return (
              <li
                key={session.id}
                className="flex items-center justify-between gap-3 rounded-md border bg-card px-4 py-3 text-sm"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div className="mt-0.5">
                    <DeviceIcon kind={kind} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium">{label}</span>
                      {session.isCurrent && (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          This device
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted-foreground">
                      {session.ipAddress ? `${session.ipAddress} · ` : ""}
                      Active {formatRelative(session.lastActiveAt)} · Signed in{" "}
                      {new Date(session.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => revoke.mutate(session)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs hover:bg-muted disabled:opacity-50"
                >
                  <LogOut className="size-3.5" aria-hidden />
                  {revokingThis ? "Signing out…" : "Sign out"}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { ChevronDown, KeyRound, Laptop, LogOut, Monitor, Moon, Settings, Sun, User } from "lucide-react";
import { toast } from "sonner";
import { navigate } from "vike/client/router";
import { accountApi, errorMessage, signOut } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session";
import { type ThemePreference, useThemeStore } from "@/lib/stores/theme";
import { ChangePasswordDialog } from "./dialog/ChangePasswordDialog";

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Signed-in user button with a dropdown for account actions. */
export function AccountMenu() {
  const email = useSessionStore((s) => s.session?.user.email);
  const isAdmin = useSessionStore((s) => s.session?.user.isAdmin === true);
  const theme = useThemeStore((s) => s.theme);
  const setTheme = useThemeStore((s) => s.setTheme);
  const [open, setOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on a click outside the menu or on Esc.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOutEverywhere = async () => {
    setOpen(false);
    try {
      await accountApi.logoutAll();
      useSessionStore.getState().setSession(null);
    } catch (err) {
      toast.error(await errorMessage(err, "Could not sign out everywhere. Try again."));
    }
  };

  const item = "block w-full rounded-sm px-2 py-1.5 text-left text-sm hover:bg-muted";

  return (
    <>
      <div ref={ref} className="relative">
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-muted"
        >
          <User className="size-4" aria-hidden />
          <span className="hidden text-xs sm:inline">{email}</span>
          <ChevronDown className="size-3.5" aria-hidden />
        </button>
        {open && (
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1 flex w-56 flex-col gap-0.5 rounded-md border bg-background p-1 shadow-md"
          >
            <div className="mb-0.5 flex items-center gap-1 border-b px-1 pb-1.5" role="group" aria-label="Color theme">
              {THEME_OPTIONS.map(({ value, label, icon: Icon }) => {
                const active = theme === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTheme(value)}
                    className={`inline-flex flex-1 items-center justify-center gap-1 rounded-sm px-1.5 py-1 text-xs transition-colors ${
                      active ? "bg-muted font-medium text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            {isAdmin && (
              <button
                type="button"
                role="menuitem"
                className={`${item} inline-flex items-center gap-2`}
                onClick={() => {
                  setOpen(false);
                  void navigate("/settings");
                }}
              >
                <Settings className="size-4" aria-hidden />
                Settings
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              className={`${item} inline-flex items-center gap-2`}
              onClick={() => {
                setOpen(false);
                void navigate("/settings#devices");
              }}
            >
              <Laptop className="size-4" aria-hidden />
              Active devices
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${item} inline-flex items-center gap-2`}
              onClick={() => {
                setOpen(false);
                setChangingPassword(true);
              }}
            >
              <KeyRound className="size-4" aria-hidden />
              Change password
            </button>
            <button
              type="button"
              role="menuitem"
              className={`${item} inline-flex items-center gap-2`}
              onClick={() => {
                setOpen(false);
                void signOut();
              }}
            >
              <LogOut className="size-4" aria-hidden />
              Sign out
            </button>
            <button type="button" role="menuitem" className={item} onClick={() => void signOutEverywhere()}>
              Sign out everywhere
            </button>
          </div>
        )}
      </div>
      <ChangePasswordDialog open={changingPassword} onClose={() => setChangingPassword(false)} />
    </>
  );
}

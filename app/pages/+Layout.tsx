import "./Layout.css";
import "./tailwind.css";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { navigate } from "vike/client/router";
import { Moon, Plus, Search, Sun } from "lucide-react";
import { Toaster } from "sonner";
import { LogoMark } from "../components/LogoMark";
import { AccountMenu } from "../features/auth/components/AccountMenu";
import { AuthForm } from "../features/auth/components/forms/AuthForm";
import { TopBarReviewLink } from "../features/flashcards/components/ReviewLinks";
import { useProactiveRefresh } from "../features/auth/hooks/use-proactive-refresh";
import { useSessionBootstrap } from "../features/auth/hooks/use-session-bootstrap";
import { useSessionStore } from "../lib/stores/session";
import { useThemeStore } from "../lib/stores/theme";
import { useUiStore } from "../lib/stores/ui";

export default function Layout({ children }: { children: React.ReactNode }) {
  const userId = useSessionStore((s) => s.session?.user.id);
  const resolvedTheme = useThemeStore((s) => s.resolvedTheme);
  const queryClient = useQueryClient();
  const { checking } = useSessionBootstrap();
  useProactiveRefresh();

  useEffect(() => useThemeStore.getState().initTheme(), []);

  // Never show one account's cached data to another.
  useEffect(() => {
    queryClient.clear();
  }, [userId, queryClient]);

  // Avoid flashing the sign-in form while a stored session is being checked.
  if (checking) return <Toaster position="bottom-center" theme={resolvedTheme} />;

  return (
    <>
      {userId && <TopBar />}
      <div id="page-container">
        <div id="page-content" className="mx-auto max-w-5xl px-5 py-6">
          {userId ? children : <AuthForm />}
        </div>
      </div>
      <Toaster position="bottom-center" theme={resolvedTheme} />
    </>
  );
}

function TopBar() {
  const search = useUiStore((s) => s.search);
  const setSearch = useUiStore((s) => s.setSearch);

  return (
    <header className="flex h-14 items-center gap-2 border-b px-3 sm:gap-3 sm:px-5">
      <a href="/" className="flex shrink-0 items-center gap-2 text-base font-medium">
        <LogoMark className="size-5 shrink-0" />
        <span className="hidden sm:inline">Neukey</span>
      </a>
      <div className="relative ml-1 min-w-0 flex-1 sm:ml-3 sm:max-w-xs">
        <Search className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search subjects"
          className="h-9 w-full rounded-md border bg-background pr-3 pl-8 text-sm outline-none focus:ring-2 focus:ring-ring/50"
        />
      </div>
      <div className="hidden flex-1 sm:block" />
      <TopBarReviewLink />
      <button
        type="button"
        onClick={() => {
          useUiStore.getState().setCreatingSubject(true);
          void navigate("/");
        }}
        aria-label="New subject"
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border bg-background px-2.5 py-1.5 text-sm hover:bg-accent sm:px-3"
      >
        <Plus className="size-4" aria-hidden />
        <span className="hidden sm:inline">New subject</span>
      </button>
      <button
        type="button"
        onClick={() => useThemeStore.getState().toggleTheme()}
        aria-label="Toggle color theme"
        title="Toggle light/dark mode"
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <Sun className="hidden size-4 dark:block" aria-hidden />
        <Moon className="block size-4 dark:hidden" aria-hidden />
      </button>
      <AccountMenu />
    </header>
  );
}

import { useState } from "react";
import type { FormEvent } from "react";
import { Network } from "lucide-react";
import { errorMessage, signIn } from "@/lib/api";

/** Sign-in and sign-up in one card. */
export function AuthForm() {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await signIn(mode, email, password);
    } catch (err) {
      setError(await errorMessage(err, "Could not sign in. Check your details and try again."));
    } finally {
      setBusy(false);
    }
  };

  const field = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  return (
    <form onSubmit={submit} className="mx-auto mt-16 flex w-full max-w-sm flex-col gap-3 rounded-xl border p-6">
      <div className="flex items-center gap-2 text-lg font-medium">
        <Network className="size-5 text-blue-600" aria-hidden />
        {mode === "login" ? "Sign in to Neukey" : "Create your account"}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Email
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Password
        <input
          type="password"
          required
          minLength={8}
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={field}
        />
        {mode === "register" && <span className="text-xs text-muted-foreground">At least 8 characters.</span>}
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
      >
        {mode === "login" ? "Sign in" : "Create account"}
      </button>
      <button
        type="button"
        onClick={() => {
          setMode(mode === "login" ? "register" : "login");
          setError(null);
        }}
        className="text-sm text-muted-foreground underline"
      >
        {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}

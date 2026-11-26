import { useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { accountApi, errorMessage } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session";

type ChangePasswordFormProps = {
  onDone: () => void;
  onCancel: () => void;
};

/** Current, new and confirm password. Keeps the current session's refresh token. */
export function ChangePasswordForm({ onDone, onCancel }: ChangePasswordFormProps) {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const mismatch = confirmPassword.length > 0 && confirmPassword !== newPassword;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (mismatch) return;
    const refreshToken = useSessionStore.getState().session?.refreshToken;
    if (!refreshToken) {
      setError("You are signed out. Sign in again to change your password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await accountApi.changePassword({ currentPassword, newPassword, refreshToken });
      toast.success("Password changed");
      onDone();
    } catch (err) {
      setError(await errorMessage(err, "Could not change password. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const field = "h-9 w-full rounded-md border bg-background px-3 text-sm outline-none focus:ring-2 focus:ring-ring/50";
  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-sm">
        Current password
        <input
          type="password"
          required
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        New password
        <input
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          className={field}
        />
        <span className="text-xs text-muted-foreground">At least 8 characters.</span>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Confirm new password
        <input
          type="password"
          required
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          aria-invalid={mismatch}
          className={field}
        />
        {mismatch && <span className="text-xs text-destructive">Passwords do not match.</span>}
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="mt-1 flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-md border bg-background px-3 text-sm hover:bg-accent"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={busy || mismatch}
          className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
        >
          {busy ? "Saving..." : "Change password"}
        </button>
      </div>
    </form>
  );
}

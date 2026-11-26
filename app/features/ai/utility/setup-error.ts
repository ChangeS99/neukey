import { navigate } from "vike/client/router";
import { toast } from "sonner";
import { useSessionStore } from "@/lib/stores/session";

/**
 * Shows an error from an AI call. A missing setup (code `setup`) gets an "Open settings" action for the admin,
 * the only one who can fix it; every other error is a plain error toast.
 */
export function toastAiError(message: string, code?: string) {
  if (code === "setup" && useSessionStore.getState().session?.user.isAdmin) {
    toast.error(message, {
      action: { label: "Open settings", onClick: () => void navigate("/settings") },
    });
    return;
  }
  toast.error(message);
}

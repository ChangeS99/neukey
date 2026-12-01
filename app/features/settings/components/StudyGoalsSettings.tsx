import { useId, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { flashcardKeys } from "@/features/flashcards/utility/flashcard-keys";
import { accountApi, errorMessage } from "@/lib/api";
import { useSessionStore } from "@/lib/stores/session";

const DEFAULT_GOAL = 20;

/** Lets each user configure their daily new-card goal (or choose Unlimited). */
export function StudyGoalsSettings() {
  const user = useSessionStore((s) => s.session?.user);
  const currentGoal = user?.dailyNewCardGoal ?? null;
  const [mode, setMode] = useState<"unlimited" | "limited">(currentGoal === null ? "unlimited" : "limited");
  const [goal, setGoal] = useState(String(currentGoal ?? DEFAULT_GOAL));
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const radioName = useId();
  const inputId = useId();

  const save = useMutation({
    mutationFn: (dailyNewCardGoal: number | null) => accountApi.updatePreferences({ dailyNewCardGoal }),
    onSuccess: (updatedUser) => {
      const session = useSessionStore.getState().session;
      if (session) useSessionStore.getState().setSession({ ...session, user: updatedUser });
      void queryClient.invalidateQueries({ queryKey: flashcardKeys.all });
      toast.success("Study goals saved");
    },
    onError: async (err) => toast.error(await errorMessage(err, "Could not save study goals")),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === "unlimited") {
      setError(null);
      save.mutate(null);
      return;
    }
    const parsed = Number.parseInt(goal, 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
      setError("Enter a daily goal between 1 and 500.");
      return;
    }
    setError(null);
    save.mutate(parsed);
  };

  return (
    <form onSubmit={onSubmit} className="flex max-w-lg flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-lg border bg-card p-4">
        <div>
          <h3 className="text-sm font-medium">Daily new-card goal</h3>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Controls how many brand-new flashcards can be introduced each day. Due cards are never capped.
          </p>
        </div>

        <label className="flex items-start gap-2.5 text-sm">
          <input
            type="radio"
            name={radioName}
            checked={mode === "unlimited"}
            onChange={() => {
              setError(null);
              setMode("unlimited");
            }}
            className="mt-0.5 size-4 accent-primary"
          />
          <span className="flex flex-col">
            <span className="font-medium">Unlimited</span>
            <span className="text-xs text-muted-foreground">
              Study as many new flashcards per day as you want.
            </span>
          </span>
        </label>

        <div className="flex items-start gap-2.5 text-sm">
          <input
            type="radio"
            id={`${radioName}-limited`}
            name={radioName}
            checked={mode === "limited"}
            onChange={() => setMode("limited")}
            className="mt-1 size-4 accent-primary"
          />
          <div className="flex flex-1 flex-col gap-2">
            <label htmlFor={`${radioName}-limited`} className="flex flex-col">
              <span className="font-medium">Daily cap</span>
              <span className="text-xs text-muted-foreground">
                Introduce up to a set number of new cards per day (1–500).
              </span>
            </label>
            <div className="flex items-center gap-2">
              <Input
                id={inputId}
                type="number"
                min={1}
                max={500}
                value={goal}
                disabled={mode !== "limited"}
                onFocus={() => setMode("limited")}
                onChange={(e) => {
                  setError(null);
                  setGoal(e.target.value);
                }}
                aria-label="New cards per day"
                className="h-8 w-24"
              />
              <span className="text-xs text-muted-foreground">new cards / day</span>
            </div>
          </div>
        </div>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : "Save goal"}
        </Button>
      </div>
    </form>
  );
}

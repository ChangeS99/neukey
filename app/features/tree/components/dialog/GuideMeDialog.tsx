import { useEffect, useMemo, useState } from "react";
import { Compass, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import type { GenerateTarget } from "@/lib/api/key-points";
import { subjectsApi, type GuideTierLevel, type SubjectGuide } from "@/lib/api/subjects";
import { buildTree } from "@/lib/domain/tree";
import type { KeyPoint, KeyPointNode } from "@/lib/domain/types";
import type { KpSection } from "@/lib/stores/tabs";
import { cn } from "@/lib/utils";

type Props = {
  subjectId: string;
  subjectTitle: string;
  keyPoints: readonly KeyPoint[];
  open: boolean;
  onClose: () => void;
  onOpenKp: (kpId: string, section: KpSection) => void;
  onExpandWithPrompt: (kpId: string, helperPrompt: string, target: GenerateTarget) => void;
};

const TIERS: { value: GuideTierLevel; label: string }[] = [
  { value: "beginner", label: "Beginner" },
  { value: "intermediate", label: "Intermediate" },
  { value: "advanced", label: "Advanced" },
];

function OutlineTree({ nodes, focusIds, nextIds, onOpenKp }: {
  nodes: readonly KeyPointNode[];
  focusIds: ReadonlySet<string>;
  nextIds: ReadonlySet<string>;
  onOpenKp: (id: string) => void;
}) {
  return (
    <ul className="flex flex-col gap-1">
      {nodes.map((n) => (
        <li key={n.id} className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-muted/50">
            <button type="button" onClick={() => onOpenKp(n.id)} className="min-w-0 truncate text-left font-medium hover:underline">
              {n.title}
            </button>
            <div className="flex shrink-0 items-center gap-1">
              {focusIds.has(n.id) && (
                <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">Focus now</span>
              )}
              {!focusIds.has(n.id) && nextIds.has(n.id) && (
                <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">Next</span>
              )}
            </div>
          </div>
          {n.children.length > 0 && (
            <div className="ml-3 border-l pl-2">
              <OutlineTree nodes={n.children} focusIds={focusIds} nextIds={nextIds} onOpenKp={onOpenKp} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Persistent, progress-aware study guide dialog with Beginner/Intermediate/Advanced filters and expansion prompts. */
export function GuideMeDialog({ subjectId, subjectTitle, keyPoints, open, onClose, onOpenKp, onExpandWithPrompt }: Props) {
  const [guide, setGuide] = useState<SubjectGuide | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tier, setTier] = useState<GuideTierLevel>("beginner");
  const [view, setView] = useState<"roadmap" | "outline">("roadmap");

  const kpMap = useMemo(() => new Map(keyPoints.map((k) => [k.id, k])), [keyPoints]);
  const roots = useMemo(() => buildTree(keyPoints), [keyPoints]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void subjectsApi
      .getGuide(subjectId)
      .then((res) => {
        if (!cancelled) {
          setGuide(res);
          setLoading(false);
        }
      })
      .catch(async (err) => {
        if (!cancelled) {
          toast.error(await errorMessage(err, "Couldn't load study guide"));
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [open, subjectId]);

  const refresh = async () => {
    if (refreshing) return;
    setRefreshing(true);
    try {
      const next = await subjectsApi.generateGuide(subjectId);
      setGuide(next);
      toast.success("Study guide updated");
    } catch (err) {
      toast.error(await errorMessage(err, "Couldn't generate study guide"));
    } finally {
      setRefreshing(false);
    }
  };

  const activeTier = guide?.guide.tiers[tier];
  const focusKps = (activeTier?.focusNow ?? []).map((id) => kpMap.get(id)).filter((k): k is KeyPoint => Boolean(k));
  const nextKps = (activeTier?.next ?? []).map((id) => kpMap.get(id)).filter((k): k is KeyPoint => Boolean(k));
  const focusSet = new Set(focusKps.map((k) => k.id));
  const nextSet = new Set(nextKps.map((k) => k.id));
  const expansions = (guide?.guide.expansions ?? []).filter((e) => kpMap.has(e.kpId));
  const stale = guide !== null && guide.kpCountSnapshot !== keyPoints.length;

  return (
    <Modal open={open} onClose={onClose} title={`Guide me — ${subjectTitle}`} className="sm:max-w-2xl" locked={refreshing}>
      {loading ? (
        <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading your study guide…
        </div>
      ) : !guide ? (
        <div className="flex flex-col items-center gap-3 py-6 text-center">
          <Compass className="size-8 text-primary" aria-hidden />
          <p className="max-w-md text-sm text-muted-foreground">
            Generate a personalized study guide organized into Beginner, Intermediate, and Advanced milestones based on your current progress and key points.
          </p>
          <Button type="button" onClick={() => void refresh()} disabled={refreshing || keyPoints.length === 0}>
            {refreshing ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Sparkles className="size-4" aria-hidden />}
            {refreshing ? "Generating guide…" : "Generate study guide"}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
              {TIERS.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setTier(t.value)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium transition-colors",
                    tier === t.value ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                <button
                  type="button"
                  onClick={() => setView("roadmap")}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs font-medium",
                    view === "roadmap" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground",
                  )}
                >
                  Focus
                </button>
                <button
                  type="button"
                  onClick={() => setView("outline")}
                  className={cn(
                    "rounded-md px-2 py-1 text-xs font-medium",
                    view === "outline" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground",
                  )}
                >
                  KP Outline
                </button>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => void refresh()} disabled={refreshing}>
                <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} aria-hidden />
                {refreshing ? "Refreshing…" : "Refresh"}
              </Button>
            </div>
          </div>

          {stale && (
            <p className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              Your key points changed since this guide was generated. Click <strong>Refresh</strong> to update it with your latest progress.
            </p>
          )}

          {guide.guide.summary && (
            <p className="rounded-lg border bg-muted/30 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
              {guide.guide.summary}
            </p>
          )}

          {view === "outline" ? (
            <div className="max-h-80 overflow-y-auto rounded-lg border p-2">
              <OutlineTree
                nodes={roots}
                focusIds={focusSet}
                nextIds={nextSet}
                onOpenKp={(id) => {
                  onClose();
                  onOpenKp(id, "notes");
                }}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <section className="flex flex-col gap-2">
                <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Focus now ({focusKps.length})
                </h3>
                {focusKps.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No focus items for this level.</p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {focusKps.map((kp) => (
                      <li key={kp.id} className="flex items-start justify-between gap-2 rounded-lg border bg-card px-3 py-2">
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenKp(kp.id, "notes");
                            }}
                            className="text-left text-sm font-medium hover:underline"
                          >
                            {kp.title}
                          </button>
                          {kp.description && <p className="mt-0.5 text-xs text-muted-foreground">{kp.description}</p>}
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 shrink-0 px-2 text-xs"
                          onClick={() => {
                            onClose();
                            onOpenKp(kp.id, "teach");
                          }}
                        >
                          Teach me
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {nextKps.length > 0 && (
                <section className="flex flex-col gap-2">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Next / Later ({nextKps.length})
                  </h3>
                  <ul className="flex flex-wrap gap-1.5">
                    {nextKps.map((kp) => (
                      <li key={kp.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenKp(kp.id, "notes");
                          }}
                          className="rounded-md border bg-muted/30 px-2.5 py-1 text-xs hover:bg-muted"
                        >
                          {kp.title}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {expansions.length > 0 && (
                <section className="flex flex-col gap-2 border-t pt-3">
                  <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                    Suggested expansions ({expansions.length})
                  </h3>
                  <ul className="flex flex-col gap-2">
                    {expansions.map((exp) => {
                      const kp = kpMap.get(exp.kpId)!;
                      return (
                        <li key={exp.kpId} className="rounded-lg border bg-muted/20 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <p className="text-sm font-medium">{kp.title}</p>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 shrink-0 px-2 text-xs"
                              onClick={() => {
                                onClose();
                                onExpandWithPrompt(exp.kpId, exp.helperPrompt, exp.target);
                              }}
                            >
                              <Sparkles className="size-3" aria-hidden />
                              Expand ({exp.target})
                            </Button>
                          </div>
                          {exp.reason && <p className="mt-1 text-xs text-muted-foreground">{exp.reason}</p>}
                          <p className="mt-1.5 rounded border bg-background px-2.5 py-1.5 text-xs text-foreground">
                            <span className="font-medium text-muted-foreground">Helper prompt: </span>
                            {exp.helperPrompt}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

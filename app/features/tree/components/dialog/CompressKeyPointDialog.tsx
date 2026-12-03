import { useEffect, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/api";
import { keyPointsApi, type ApiKeyPoint, type CompressJudgeResult } from "@/lib/api/key-points";
import { treeKeys } from "../../utility/tree-keys";

type Props = {
  subjectId: string;
  keyPoint: ApiKeyPoint;
  open: boolean;
  onClose: () => void;
};

const VERDICT_LABEL: Record<CompressJudgeResult["verdict"], string> = {
  compress: "Recommended: Compress into covers",
  partial: "Opinion: Partial / mixed",
  keep_nested: "Recommended: Keep nested",
};

/** Evaluates nested key points with an AI judge, shows its opinion + warnings, and lets the user decide whether to compress. */
export function CompressKeyPointDialog({ subjectId, keyPoint, open, onClose }: Props) {
  const qc = useQueryClient();
  const [loading, setLoading] = useState(true);
  const [judge, setJudge] = useState<CompressJudgeResult | null>(null);
  const [selected, setSelected] = useState<boolean[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    setLoading(true);
    setJudge(null);
    void keyPointsApi
      .judgeCompress(keyPoint.id, ac.signal)
      .then((res) => {
        if (ac.signal.aborted) return;
        setJudge(res);
        setSelected(res.covers.map(() => true));
        setLoading(false);
      })
      .catch(async (err) => {
        if (ac.signal.aborted) return;
        toast.error(await errorMessage(err, "Couldn't evaluate nested key points"));
        setLoading(false);
        onClose();
      });
    return () => ac.abort();
  }, [keyPoint.id, open, onClose]);

  const chosen = judge ? judge.covers.filter((_, i) => selected[i]) : [];

  const confirm = async () => {
    if (chosen.length === 0 || submitting) return;
    setSubmitting(true);
    try {
      await keyPointsApi.compressToCover(keyPoint.id, chosen);
      await qc.invalidateQueries({ queryKey: treeKeys.bySubject(subjectId) });
      toast.success("Compressed nested key points into covers");
      onClose();
    } catch (err) {
      toast.error(await errorMessage(err, "Couldn't compress key points"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Compress "${keyPoint.title}"`} className="sm:max-w-xl" locked={submitting}>
      {loading ? (
        <div className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Evaluating nested key points…
        </div>
      ) : judge ? (
        <div className="flex flex-col gap-4">
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="text-sm font-medium">{VERDICT_LABEL[judge.verdict]}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{judge.reason}</p>
          </div>

          {judge.warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden />
                Warnings
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                {judge.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {judge.covers.length > 0 && (
            <div className="flex flex-col gap-2">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Proposed cover items ({chosen.length} selected)
              </p>
              <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto">
                {judge.covers.map((c, i) => (
                  <li key={i} className="flex items-start gap-2 rounded-lg border bg-background px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selected[i] ?? false}
                      onChange={() => setSelected((s) => s.map((v, j) => (j === i ? !v : v)))}
                      className="mt-1 size-4 shrink-0 accent-primary"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-snug">{c.title}</p>
                      {c.description && <p className="mt-0.5 text-xs text-muted-foreground">{c.description}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
              Keep nested
            </Button>
            <Button
              type="button"
              variant={judge.verdict === "keep_nested" ? "destructive" : "default"}
              disabled={chosen.length === 0 || submitting}
              onClick={() => void confirm()}
            >
              {submitting ? "Compressing…" : `Compress (${chosen.length})`}
            </Button>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

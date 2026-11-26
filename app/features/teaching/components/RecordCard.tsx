import { Check, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { timeAgo } from "@/features/subjects/utility/time";
import type { TeachingRecord } from "@/lib/api";
import { noteHref } from "@/lib/stores/tabs";
import { BloomBadge, stageLabel } from "./BloomLadder";
import ChatMarkdown from "./ChatMarkdown";
import { VerdictChip } from "./VerdictChip";

type Props = {
  subjectId: string;
  kpId: string;
  record: TeachingRecord;
  onTeachAgain: () => void;
  disabled: boolean;
};

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div>
      <h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">
        {items.map((item, i) => (
          <li key={i}>
            <ChatMarkdown text={item} />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** One saved session: its level, verified level, summary, per-level results, misconceptions and gaps. */
export function RecordCard({ subjectId, kpId, record, onTeachAgain, disabled }: Props) {
  return (
    <article className="flex flex-col gap-3 rounded-lg border p-3">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <BloomBadge level={record.bloomLevel} />
          {record.verifiedLevel && (
            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400">
              <Check className="size-3.5" aria-hidden />
              Verified: {stageLabel(record.verifiedLevel)}
            </span>
          )}
          <time dateTime={record.createdAt} className="text-xs text-muted-foreground">
            {timeAgo(record.createdAt)}
          </time>
          {record.noteId && (
            <a
              href={noteHref(subjectId, kpId, record.noteId)}
              className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              <FileText className="size-3.5" aria-hidden />
              Revision note
            </a>
          )}
        </div>
        <Button variant="outline" size="sm" disabled={disabled} onClick={onTeachAgain} className="h-7 px-2 text-xs">
          Teach again
        </Button>
      </header>
      <div className="text-sm">
        <ChatMarkdown text={record.summary} />
      </div>
      {record.levels.length > 0 && (
        <div>
          <h4 className="text-xs font-medium text-muted-foreground">Levels</h4>
          <ul aria-label="Level results" className="mt-1 flex flex-col gap-1.5">
            {record.levels.map((item) => (
              <li key={item.level} className="flex flex-col gap-0.5 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium">{stageLabel(item.level)}</span>
                  <VerdictChip verdict={item.verdict} />
                </div>
                {item.summary && (
                  <div className="line-clamp-2 text-xs text-muted-foreground">
                    <ChatMarkdown text={item.summary} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <List title="Misconceptions" items={record.misconceptions} />
      <List title="Gaps" items={record.gaps} />
    </article>
  );
}

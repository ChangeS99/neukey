import { ClipboardList } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import type { TeachingRecord } from "@/lib/api";
import { RecordCard } from "./RecordCard";

type Props = {
  subjectId: string;
  kpId: string;
  records: TeachingRecord[];
  onTeachAgain: () => void;
  disabled: boolean;
};

/** Saved sessions for a key point, newest first. */
export function RecordsView({ subjectId, kpId, records, onTeachAgain, disabled }: Props) {
  if (records.length === 0) {
    return (
      <EmptyState icon={ClipboardList} headline="No records yet" body="Finish a session to save its summary here." />
    );
  }

  const newestFirst = [...records].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return (
    <div className="flex flex-col gap-3 p-4">
      {newestFirst.map((record) => (
        <RecordCard
          key={record.id}
          subjectId={subjectId}
          kpId={kpId}
          record={record}
          onTeachAgain={onTeachAgain}
          disabled={disabled}
        />
      ))}
    </div>
  );
}

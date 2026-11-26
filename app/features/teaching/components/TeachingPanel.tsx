import { useState } from "react";
import { ArrowLeft, GraduationCap } from "lucide-react";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useTeachingState } from "../hooks/use-teaching";
import { useTeachingStream } from "../hooks/use-teaching-stream";
import { RecordsView } from "./RecordsView";
import { SessionView } from "./SessionView";

type Props = {
  subjectId: string;
  kpId: string;
};

type View = "session" | "records";

/** Teaching for one key point: the current session, or the saved records of past sessions. */
export function TeachingPanel({ subjectId, kpId }: Props) {
  const { data, isLoading, isError } = useTeachingState(kpId);
  const stream = useTeachingStream(kpId);
  const [view, setView] = useState<View>("session");

  const active = data?.active ?? null;
  const records = data?.records ?? [];
  const showSession = active !== null || stream.turn !== null;
  const bounded = view === "session" && showSession;

  const startSession = () => {
    setView("session");
    void stream.start();
  };

  const showRecords = () => setView("records");

  return (
    <div
      className={cn(
        "flex flex-col",
        // The session keeps to the viewport so its conversation scrolls inside; records grow with the page.
        bounded ? "h-[calc(100dvh-22rem)] min-h-[26rem]" : "min-h-[24rem]",
      )}
    >
      {isLoading && <p className="p-4 text-sm text-muted-foreground">Loading...</p>}
      {isError && <p className="p-4 text-sm text-destructive">Could not load teaching for this key point.</p>}

      {!isLoading && !isError && view === "records" && (
        <>
          <div className="mb-3 flex items-center justify-between gap-2">
            <Button variant="ghost" size="sm" className="-ml-2 gap-1.5" onClick={() => setView("session")}>
              <ArrowLeft aria-hidden />
              {showSession ? "Back to session" : "Back"}
            </Button>
            <p className="text-sm text-muted-foreground">Past records ({records.length})</p>
          </div>
          <RecordsView
            subjectId={subjectId}
            kpId={kpId}
            records={records}
            onTeachAgain={startSession}
            disabled={stream.busy}
          />
        </>
      )}

      {!isLoading && !isError && view === "session" && showSession && (
        <SessionView
          subjectId={subjectId}
          kpId={kpId}
          session={active?.session ?? null}
          messages={active?.messages ?? []}
          checkpoints={active?.checkpoints ?? []}
          turn={stream.turn}
          busy={stream.busy}
          onSend={(text) => (active ? stream.send(active.session.id, text) : Promise.resolve(false))}
          onStop={stream.stop}
          onOpenLevel={() => active && void stream.open(active.session.id)}
          onFinished={showRecords}
          recordCount={records.length}
          onShowRecords={showRecords}
        />
      )}

      {!isLoading && !isError && view === "session" && !showSession && (
        <EmptyState
          icon={GraduationCap}
          headline="Teach yourself this key point"
          body="The tutor asks questions one at a time at the Bloom level you pick in the session panel. Move up when you feel ready, and finish when you want to save a summary."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={startSession} disabled={stream.busy}>
                Start session
              </Button>
              {records.length > 0 && (
                <Button variant="outline" onClick={showRecords}>
                  Past records ({records.length})
                </Button>
              )}
            </div>
          }
        />
      )}
    </div>
  );
}

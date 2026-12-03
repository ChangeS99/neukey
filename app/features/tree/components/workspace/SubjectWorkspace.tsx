import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { navigate } from "vike/client/router";
import { ArrowLeft, Compass, ListTree, Network, Plus, Sparkles } from "lucide-react";
import { usePageContext } from "vike-react/usePageContext";
import { withFallback } from "vike-react-query";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import { SubjectIcon } from "@/features/subjects/components/SubjectIcon";
import { SubjectMenu } from "@/features/subjects/components/SubjectMenu";
import { getAncestorIds, getDescendantIds } from "@/lib/domain/tree";
import { isKpSection, kpHref, useTabsStore } from "@/lib/stores/tabs";
import { useTreeStore } from "@/lib/stores/tree";
import { useUiStore } from "@/lib/stores/ui";
import { SUBJECT_ROOT_ID } from "../../utility/expansion";
import { useCreateKeyPoint, useKeyPoints } from "../../hooks/use-key-points";
import { CompressKeyPointDialog } from "../dialog/CompressKeyPointDialog";
import { DeleteKeyPointDialog } from "../dialog/DeleteKeyPointDialog";
import { EditKeyPointDialog } from "../dialog/EditKeyPointDialog";
import { GenerateKeyPointsDialog } from "../dialog/GenerateKeyPointsDialog";
import { GuideMeDialog } from "../dialog/GuideMeDialog";
import { MoveKeyPointDialog } from "../dialog/MoveKeyPointDialog";
import { AddKeyPointPanel } from "../AddKeyPointPanel";
import { KeyPointGraph } from "../KeyPointGraph";
import { KeyPointOutline } from "../KeyPointOutline";
import { SubjectReviewButton, SubjectScheduleLink } from "@/features/flashcards/components/ReviewLinks";
import { WorkspaceTabs } from "./WorkspaceTabs";

type Props = { subjectId: string; activeKpId?: string; children?: ReactNode };

type Subject = ReturnType<typeof useSubjects>["data"][number];

/** Looks the subject up first so an unknown or stale id never reaches the key-points request. */
function SubjectWorkspaceContent(props: Props) {
  const { data: subjects } = useSubjects();
  const subject = subjects.find((s) => s.id === props.subjectId);
  if (!subject) {
    return (
      <div className="flex flex-col gap-2">
        <h1 className="text-xl font-semibold">Subject not found</h1>
        <a href="/" className="text-sm underline">
          Back to your subjects
        </a>
      </div>
    );
  }
  return <SubjectWorkspaceBody {...props} subject={subject} />;
}

function SubjectWorkspaceBody({ subjectId, activeKpId, children, subject }: Props & { subject: Subject }) {
  const { data: keyPoints } = useKeyPoints(subjectId);
  const createKp = useCreateKeyPoint(subjectId);
  const closeTab = useTabsStore((s) => s.closeTab);
  const [adding, setAdding] = useState<{ parentId: string | null } | null>(null);
  const [viewMode, setViewMode] = useState<"graph" | "outline">("graph");
  const [guideOpen, setGuideOpen] = useState(false);
  // Which parent the LLM generation dialog is drafting under (null is the subject root).
  const [generating, setGenerating] = useState<{
    parentId: string | null;
    guidance?: string;
    target?: "nested" | "cover";
  } | null>(null);
  // Which key point's dialog is open, and which one.
  const [dialog, setDialog] = useState<{ kind: "edit" | "move" | "delete" | "compress"; id: string } | null>(null);
  const target = dialog ? keyPoints.find((kp) => kp.id === dialog.id) : undefined;

  // Saves under the open parent and keeps the add panel open; resolves false on failure.
  const submitKp = async (title: string): Promise<boolean> => {
    if (!adding) return false;
    try {
      const kp = await createKp.mutateAsync({ title, parentId: adding.parentId });
      if (adding.parentId) useTreeStore.getState().setExpanded(adding.parentId, true);
      useTreeStore.getState().setExpanded(SUBJECT_ROOT_ID, true);
      useUiStore.getState().selectNode(kp.id);
      return true;
    } catch (err) {
      toast.error(await errorMessage(err, "Could not add the key point"));
      return false;
    }
  };

  // After a delete, move the view and selection to the parent if they were inside the removed branch.
  const onDeleted = (parentId: string | null) => {
    if (!dialog) return;
    const gone = new Set([dialog.id, ...getDescendantIds(keyPoints, dialog.id)]);
    gone.forEach((id) => closeTab(id));
    const viewingGone = !!activeKpId && gone.has(activeKpId);
    if (viewingGone) void navigate(parentId ? kpHref(subjectId, parentId, "notes") : `/subjects/${subjectId}`);
    const selected = useUiStore.getState().selectedNodeId;
    if (viewingGone || (selected && gone.has(selected))) useUiStore.getState().selectNode(parentId ?? SUBJECT_ROOT_ID);
  };

  const { urlParsed, routeParams } = usePageContext();
  const kpParam = urlParsed.search.kp;

  useEffect(() => {
    useTabsStore.getState().reset();
  }, [subjectId]);

  // The URL decides the active tab; make sure a visited key point has a tab.
  const section = routeParams.section;
  useEffect(() => {
    if (activeKpId && section && isKpSection(section)) useTabsStore.getState().openKp(activeKpId, section);
  }, [activeKpId, section]);

  const titles = useMemo(
    () => new Map([[SUBJECT_ROOT_ID, `About ${subject.title}`], ...keyPoints.map((kp) => [kp.id, kp.title] as const)]),
    [keyPoints, subject, subjectId],
  );

  useEffect(() => {
    if (!kpParam || !keyPoints.some((kp) => kp.id === kpParam)) return;
    useTreeStore.getState().setManyExpanded(getAncestorIds(keyPoints, kpParam), true);
    useUiStore.getState().selectNode(kpParam);
  }, [kpParam, keyPoints]);

  // Floating UI over the canvas: the add panel while adding, otherwise the empty-subject card.
  const addingTitle = adding?.parentId ? (keyPoints.find((k) => k.id === adding.parentId)?.title ?? "") : subject.title;
  let overlay: ReactNode = null;
  if (adding) {
    overlay = (
      <AddKeyPointPanel
        key={adding.parentId ?? "root"}
        parentTitle={addingTitle}
        placeholder={adding.parentId ? `New key point inside "${addingTitle}"` : `New key point in ${subject.title}`}
        onAdd={submitKp}
        onClose={() => setAdding(null)}
        pending={createKp.isPending}
      />
    );
  } else if (keyPoints.length === 0) {
    overlay = (
      <div className="canvas-overlay pointer-events-auto absolute inset-x-0 bottom-6 flex justify-center px-4">
        <div className="w-full max-w-sm rounded-xl border bg-card p-5 text-center shadow-sm">
          <h2 className="text-base font-semibold">Start this subject</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Draft a syllabus from the web, or add key points yourself.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => setGenerating({ parentId: null })}
              className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm text-primary-foreground hover:bg-primary/90"
            >
              <Sparkles className="size-4" aria-hidden />
              Generate outline
            </button>
            <button
              type="button"
              onClick={() => setAdding({ parentId: null })}
              className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent"
            >
              <Plus className="size-4" aria-hidden />
              Add key point
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <a href="/" aria-label="Back to subjects" className="rounded-md p-1.5 text-muted-foreground hover:bg-muted">
          <ArrowLeft className="size-4" aria-hidden />
        </a>
        <SubjectIcon emoji={subject.emoji} color={subject.color} className="size-7" />
        <h1 className="min-w-0 flex-1 truncate text-xl font-semibold">{subject.title}</h1>
        <button
          type="button"
          onClick={() => setGuideOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-sm hover:bg-accent"
        >
          <Compass className="size-4 text-muted-foreground" aria-hidden />
          Guide me
        </button>
        <SubjectScheduleLink subjectId={subjectId} />
        <SubjectReviewButton subjectId={subjectId} />
        <SubjectMenu subject={subject} onDeleted={() => void navigate("/")} />
      </header>

      <WorkspaceTabs
        subjectId={subjectId}
        subjectTitle={subject.title}
        activeKpId={activeKpId}
        titleOf={(id) => titles.get(id) ?? id}
      />

      <div hidden={!!activeKpId} className="flex flex-col gap-2">
        <div className="flex items-center justify-end">
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="group" aria-label="View mode">
            <button
              type="button"
              onClick={() => setViewMode("graph")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === "graph" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Network className="size-3.5" aria-hidden />
              Graph
            </button>
            <button
              type="button"
              onClick={() => setViewMode("outline")}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === "outline" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <ListTree className="size-3.5" aria-hidden />
              Outline
            </button>
          </div>
        </div>

        {viewMode === "graph" ? (
          <KeyPointGraph
            subjectTitle={subject.title}
            keyPoints={keyPoints}
            onOpenKp={(kpId, section) => void navigate(kpHref(subjectId, kpId, section))}
            onAddChild={(parentId) => setAdding({ parentId })}
            onGenerate={(parentId) => setGenerating({ parentId })}
            onEditKp={(id) => setDialog({ kind: "edit", id })}
            onMoveKp={(id) => setDialog({ kind: "move", id })}
            onDeleteKp={(id) => setDialog({ kind: "delete", id })}
            onCompressKp={(id) => setDialog({ kind: "compress", id })}
            overlay={overlay}
          />
        ) : (
          <>
            {adding && overlay}
            <KeyPointOutline
              subjectTitle={subject.title}
              keyPoints={keyPoints}
              onOpenKp={(kpId, section) => void navigate(kpHref(subjectId, kpId, section))}
              onAddChild={(parentId) => setAdding({ parentId })}
              onGenerate={(parentId) => setGenerating({ parentId })}
              onEditKp={(id) => setDialog({ kind: "edit", id })}
              onMoveKp={(id) => setDialog({ kind: "move", id })}
              onDeleteKp={(id) => setDialog({ kind: "delete", id })}
              onCompressKp={(id) => setDialog({ kind: "compress", id })}
            />
          </>
        )}
      </div>

      {generating && (
        <GenerateKeyPointsDialog
          subjectId={subjectId}
          subjectTitle={subject.title}
          parentId={generating.parentId}
          parentTitle={keyPoints.find((kp) => kp.id === generating.parentId)?.title}
          parentCovers={keyPoints.find((kp) => kp.id === generating.parentId)?.covers}
          initialGuidance={generating.guidance}
          initialTarget={generating.target}
          isOutline={generating.parentId === null && keyPoints.length === 0}
          open
          onClose={() => setGenerating(null)}
          onAccepted={(parentId) => useTreeStore.getState().setExpanded(parentId ?? SUBJECT_ROOT_ID, true)}
        />
      )}

      {guideOpen && (
        <GuideMeDialog
          subjectId={subjectId}
          subjectTitle={subject.title}
          keyPoints={keyPoints}
          open={guideOpen}
          onClose={() => setGuideOpen(false)}
          onOpenKp={(kpId, sec) => void navigate(kpHref(subjectId, kpId, sec))}
          onExpandWithPrompt={(kpId, guidance, target) => setGenerating({ parentId: kpId, guidance, target })}
        />
      )}

      {target && (
        <>
          <EditKeyPointDialog
            subjectId={subjectId}
            keyPoint={target}
            open={dialog?.kind === "edit"}
            onClose={() => setDialog(null)}
          />
          <MoveKeyPointDialog
            subjectId={subjectId}
            subjectTitle={subject.title}
            keyPoint={target}
            keyPoints={keyPoints}
            open={dialog?.kind === "move"}
            onClose={() => setDialog(null)}
          />
          <DeleteKeyPointDialog
            subjectId={subjectId}
            keyPoint={target}
            keyPoints={keyPoints}
            open={dialog?.kind === "delete"}
            onClose={() => setDialog(null)}
            onDeleted={onDeleted}
          />
          <CompressKeyPointDialog
            subjectId={subjectId}
            keyPoint={target}
            open={dialog?.kind === "compress"}
            onClose={() => setDialog(null)}
          />
        </>
      )}

      {activeKpId && children}
    </div>
  );
}

export const SubjectWorkspace = withFallback(
  SubjectWorkspaceContent,
  () => <p className="text-sm text-muted-foreground">Loading subject…</p>,
  ({ retry }) => (
    <p className="text-sm">
      Couldn't load this subject.{" "}
      <button type="button" className="underline" onClick={() => retry()}>
        Try again
      </button>
    </p>
  ),
);

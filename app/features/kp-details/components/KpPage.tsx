import { useMemo } from "react";
import { withFallback } from "vike-react-query";
import { useSubjects } from "@/features/subjects/hooks/use-subjects";
import { SUBJECT_ROOT_ID } from "@/features/tree/utility/expansion";
import { useKeyPoints } from "@/features/tree/hooks/use-key-points";
import { buildTree, countDescendants, getAncestorIds } from "@/lib/domain/tree";
import type { KeyPointNode } from "@/lib/domain/types";
import { isKpSection } from "@/lib/stores/tabs";
import { KpDetailsView } from "./KpDetailsView";

function find(nodes: readonly KeyPointNode[], id: string): KeyPointNode | undefined {
  for (const n of nodes) {
    const hit = n.id === id ? n : find(n.children, id);
    if (hit) return hit;
  }
  return undefined;
}

type Props = { subjectId: string; kpId: string; section: string };

function KpPageContent({ subjectId, kpId, section }: Props) {
  const { data: keyPoints } = useKeyPoints(subjectId);
  const { data: subjects } = useSubjects();
  const node = useMemo(() => find(buildTree(keyPoints), kpId), [keyPoints, kpId]);

  const subject = subjects.find((s) => s.id === subjectId);
  if (kpId === SUBJECT_ROOT_ID && subject) {
    // The subject itself: its own notes, sources and links (none yet).
    return (
      <KpDetailsView
        subjectId={subjectId}
        keyPoint={{
          id: SUBJECT_ROOT_ID,
          subjectId,
          parentId: null,
          title: subject.title,
          description: "The whole subject",
          covers: [],
          priority: "standard",
          position: 0,
          createdAt: subject.createdAt,
          noteCount: 0,
          sourceCount: 0,
          linkCount: 0,
        }}
        ancestors={[]}
        descendantCount={keyPoints.length}
        section={isKpSection(section) ? section : "notes"}
      />
    );
  }
  if (!node) return <p className="text-sm text-muted-foreground">This key point doesn't exist.</p>;

  const titles = new Map(keyPoints.map((kp) => [kp.id, kp.title]));
  return (
    <KpDetailsView
      subjectId={subjectId}
      keyPoint={node}
      ancestors={getAncestorIds(keyPoints, kpId).map((id) => ({ id, title: titles.get(id) ?? id }))}
      descendantCount={countDescendants(node)}
      section={isKpSection(section) ? section : "notes"}
    />
  );
}

export const KpPage = withFallback(
  KpPageContent,
  () => <p className="text-sm text-muted-foreground">Loading key point…</p>,
  ({ retry }) => (
    <p className="text-sm">
      Couldn't load this key point.{" "}
      <button type="button" className="underline" onClick={() => retry()}>
        Try again
      </button>
    </p>
  ),
);

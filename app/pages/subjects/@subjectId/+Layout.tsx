import type { ReactNode } from "react";
import { usePageContext } from "vike-react/usePageContext";
import { SubjectWorkspace } from "@/features/tree/components/workspace/SubjectWorkspace";

/**
 * Shared by every page under /subjects/@subjectId. Vike keeps the layout
 * mounted while navigating between the graph and key-point pages, so the
 * graph keeps its zoom, pan and expansion.
 */
export default function Layout({ children }: { children: ReactNode }) {
  const { routeParams } = usePageContext();
  return (
    <SubjectWorkspace subjectId={routeParams.subjectId} activeKpId={routeParams.kpId}>
      {children}
    </SubjectWorkspace>
  );
}

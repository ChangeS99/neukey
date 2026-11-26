import { usePageContext } from "vike-react/usePageContext";
import { SubjectSchedule } from "@/features/flashcards/components/schedule/SubjectSchedule";

/** Review schedule for one subject at /subjects/:subjectId/reviews. */
export default function Page() {
  const { routeParams } = usePageContext();
  return <SubjectSchedule subjectId={routeParams.subjectId!} />;
}

import { usePageContext } from "vike-react/usePageContext";
import { KpPage } from "@/features/kp-details/components/KpPage";

export default function Page() {
  const { routeParams } = usePageContext();
  return <KpPage subjectId={routeParams.subjectId} kpId={routeParams.kpId} section={routeParams.section} />;
}

import { AttachmentList } from "./AttachmentList";

/** Sources tab of a key point: reference materials, with or without a link. */
export function SourcesPanel({ kpId }: { kpId: string }) {
  return <AttachmentList kpId={kpId} kind="source" />;
}

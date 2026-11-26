import { AttachmentList } from "./AttachmentList";

/** Links tab of a key point: web links saved for this key point. */
export function LinksPanel({ kpId }: { kpId: string }) {
  return <AttachmentList kpId={kpId} kind="link" />;
}

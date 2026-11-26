import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  attachmentsApi,
  errorMessage,
  type Attachment,
  type AttachmentKind,
  type CreateAttachmentInput,
  type UpdateAttachmentInput,
} from "@/lib/api";
import { useRefreshCounts } from "@/features/tree/hooks/use-refresh-counts";

export const attachmentKeys = {
  byKp: (kpId: string, kind: AttachmentKind) => ["attachments", kpId, kind] as const,
};

const label = (kind: AttachmentKind) => (kind === "source" ? "source" : "link");

export function useAttachments(kpId: string, kind: AttachmentKind) {
  return useQuery({
    queryKey: attachmentKeys.byKp(kpId, kind),
    queryFn: () => attachmentsApi.list(kpId, kind),
  });
}

export function useCreateAttachment(kpId: string, kind: AttachmentKind) {
  const qc = useQueryClient();
  const refresh = useRefreshCounts();
  return useMutation({
    mutationFn: (input: Omit<CreateAttachmentInput, "kind">) => attachmentsApi.create(kpId, { ...input, kind }),
    onSuccess: (item) => {
      qc.setQueryData<Attachment[]>(attachmentKeys.byKp(kpId, kind), (old) => [item, ...(old ?? [])]);
      refresh();
    },
    onError: async (err) => toast.error(await errorMessage(err, `Could not add the ${label(kind)}`)),
  });
}

export function useUpdateAttachment(kpId: string, kind: AttachmentKind) {
  const qc = useQueryClient();
  const refresh = useRefreshCounts();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAttachmentInput }) => attachmentsApi.update(id, input),
    onSuccess: (item) => {
      qc.setQueryData<Attachment[]>(attachmentKeys.byKp(kpId, kind), (old) =>
        old?.map((a) => (a.id === item.id ? item : a)),
      );
      refresh();
    },
    onError: async (err) => toast.error(await errorMessage(err, `Could not save the ${label(kind)}`)),
  });
}

export function useDeleteAttachment(kpId: string, kind: AttachmentKind) {
  const qc = useQueryClient();
  const refresh = useRefreshCounts();
  return useMutation({
    mutationFn: (id: string) => attachmentsApi.remove(id).then(() => id),
    onSuccess: (id) => {
      qc.setQueryData<Attachment[]>(attachmentKeys.byKp(kpId, kind), (old) => old?.filter((a) => a.id !== id));
      refresh();
    },
    onError: async (err) => toast.error(await errorMessage(err, `Could not delete the ${label(kind)}`)),
  });
}

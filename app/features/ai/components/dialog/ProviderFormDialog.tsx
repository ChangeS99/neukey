import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Modal } from "@/components/Modal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { errorCode, errorMessage, type AiProvider, type AiProviderKind, type UpdateAiProviderInput } from "@/lib/api";
import { useCreateAiProvider, useUpdateAiProvider } from "../../hooks/use-ai-providers";
import { PROVIDER_KINDS, providerKindLabel } from "../../utility/provider-kinds";

type ProviderFormDialogProps = {
  /** The provider to edit, or null to add one. */
  provider: AiProvider | null;
  open: boolean;
  onClose: () => void;
};

export function ProviderFormDialog({ provider, open, onClose }: ProviderFormDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={provider ? "Edit provider" : "Add provider"}
      locked={false}
    >
      <ProviderForm provider={provider} onDone={onClose} onCancel={onClose} />
    </Modal>
  );
}

type ProviderFormProps = {
  provider: AiProvider | null;
  onDone: () => void;
  onCancel: () => void;
};

const field = "flex flex-col gap-1.5";

function ProviderForm({ provider, onDone, onCancel }: ProviderFormProps) {
  const editing = provider !== null;
  const [kind, setKind] = useState<AiProviderKind>(provider?.kind ?? "openai");
  const [label, setLabel] = useState(provider?.label ?? providerKindLabel("openai"));
  const [baseUrl, setBaseUrl] = useState(provider?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [rejected, setRejected] = useState<string | null>(null);
  const create = useCreateAiProvider();
  const update = useUpdateAiProvider();
  const busy = create.isPending || update.isPending;
  const isCompatible = kind === "compatible";
  const kindInfo = PROVIDER_KINDS.find((k) => k.value === kind);

  const chooseKind = (next: AiProviderKind) => {
    // Follow the kind's own label until the user has typed a different one.
    if (label === providerKindLabel(kind)) setLabel(providerKindLabel(next));
    setKind(next);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setRejected(null);
    const trimmedLabel = label.trim();
    const trimmedUrl = baseUrl.trim();
    const key = apiKey.trim();
    try {
      if (provider) {
        const patch: UpdateAiProviderInput = {};
        if (trimmedLabel !== provider.label) patch.label = trimmedLabel;
        if (isCompatible && trimmedUrl !== (provider.baseUrl ?? "")) patch.baseUrl = trimmedUrl;
        if (key) patch.apiKey = key;
        if (Object.keys(patch).length > 0) await update.mutateAsync({ id: provider.id, input: patch });
      } else {
        await create.mutateAsync({
          kind,
          label: trimmedLabel,
          apiKey: key,
          ...(isCompatible ? { baseUrl: trimmedUrl } : {}),
        });
      }
      toast.success(editing ? "Provider updated" : "Provider added");
      onDone();
    } catch (err) {
      const message = await errorMessage(err, "Could not save the provider");
      if ((await errorCode(err)) === "ai_provider_rejected") setRejected(message);
      else toast.error(message);
    }
  };

  // The key is checked on the server whenever a provider is added, and when its key or URL changes.
  const checkingKey = !editing || apiKey.trim() !== "" || (isCompatible && baseUrl.trim() !== (provider?.baseUrl ?? ""));
  const submitLabel = busy ? (checkingKey ? "Checking key…" : "Saving…") : editing ? "Save" : "Add provider";

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className={field}>
        <Label htmlFor="ai-provider-kind">Provider</Label>
        <Select value={kind} onValueChange={(v) => chooseKind(v as AiProviderKind)} disabled={editing || busy}>
          <SelectTrigger id="ai-provider-kind" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PROVIDER_KINDS.map((k) => (
              <SelectItem key={k.value} value={k.value}>
                {k.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {kindInfo && <p className="text-xs text-muted-foreground">{kindInfo.hint}</p>}
      </div>

      <div className={field}>
        <Label htmlFor="ai-provider-label">Label</Label>
        <Input
          id="ai-provider-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={60}
          required
          disabled={busy}
        />
      </div>

      {isCompatible && (
        <div className={field}>
          <Label htmlFor="ai-provider-base-url">Base URL</Label>
          <Input
            id="ai-provider-base-url"
            type="url"
            inputMode="url"
            placeholder="https://api.example.com/v1"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            required
            disabled={busy}
          />
        </div>
      )}

      <div className={field}>
        <Label htmlFor="ai-provider-key">API key</Label>
        <Input
          id="ai-provider-key"
          type="password"
          autoComplete="off"
          maxLength={500}
          required={!editing}
          placeholder={editing ? "Leave blank to keep the current key" : "Paste the API key"}
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          disabled={busy}
        />
        {provider && <p className="text-xs text-muted-foreground">Current key ends in {provider.keyHint.replace(/^…/, "")}</p>}
      </div>

      {rejected && (
        <p role="alert" className="text-sm text-destructive">
          {rejected}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

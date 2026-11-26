import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AiProvider } from "@/lib/api";
import { useAiProviders } from "../hooks/use-ai-providers";
import { providerKindLabel } from "../utility/provider-kinds";
import { DeleteProviderDialog } from "./dialog/DeleteProviderDialog";
import { ProviderFormDialog } from "./dialog/ProviderFormDialog";

/** The user's AI accounts: add, edit and delete. */
export function ProvidersSection() {
  const providers = useAiProviders();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<AiProvider | null>(null);
  const [deleting, setDeleting] = useState<AiProvider | null>(null);

  const list = providers.data ?? [];

  return (
    <section className="flex flex-col gap-3" aria-labelledby="ai-providers-heading">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 id="ai-providers-heading" className="text-base font-medium">
            Providers
          </h3>
          <p className="text-sm text-muted-foreground">Accounts that hold your API keys.</p>
        </div>
        {list.length > 0 && (
          <Button size="sm" onClick={() => setAdding(true)} className="shrink-0">
            <Plus aria-hidden />
            Add provider
          </Button>
        )}
      </div>

      {providers.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
      {providers.isError && <p className="text-sm text-destructive">Could not load your providers.</p>}

      {providers.isSuccess && list.length === 0 && (
        <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed p-5">
          <p className="text-sm text-muted-foreground">
            Neukey uses your own AI account. Add an API key from OpenAI, Anthropic, Google, or any OpenAI-compatible
            service.
          </p>
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Add provider
          </Button>
        </div>
      )}

      {list.length > 0 && (
        <ul className="flex flex-col gap-2">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-lg border p-3">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{p.label}</div>
                <div className="truncate text-xs text-muted-foreground">
                  {providerKindLabel(p.kind)}
                  {p.baseUrl && <span> · {p.baseUrl}</span>}
                </div>
                <div className="font-mono text-xs text-muted-foreground">Key {p.keyHint}</div>
              </div>
              <Button variant="ghost" size="icon" aria-label={`Edit ${p.label}`} onClick={() => setEditing(p)}>
                <Pencil aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Delete ${p.label}`} onClick={() => setDeleting(p)}>
                <Trash2 aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <ProviderFormDialog provider={null} open={adding} onClose={() => setAdding(false)} />
      <ProviderFormDialog provider={editing} open={editing !== null} onClose={() => setEditing(null)} />
      <DeleteProviderDialog provider={deleting} onClose={() => setDeleting(null)} />
    </section>
  );
}

import { useState, type FormEvent } from "react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errorCode, errorMessage, type WebProvider, type WebProviderKind } from "@/lib/api";
import { useRemoveWebProvider, useSetWebProvider, useWebProvider } from "../hooks/use-web-search";
import { WEB_PROVIDERS, webProviderInfo } from "../utility/web-providers";

/** The web search provider: the user's own key for a search service, or none. */
export function WebSearchSettings() {
  const provider = useWebProvider();
  const [changing, setChanging] = useState(false);
  const [removing, setRemoving] = useState(false);
  const { mutateAsync: removeProvider, isPending: removePending } = useRemoveWebProvider();

  const current = provider.data ?? null;
  const info = current ? webProviderInfo(current.kind) : undefined;

  const confirmRemove = async () => {
    try {
      await removeProvider();
      setRemoving(false);
    } catch {
      // The mutation's onError already shows a toast.
    }
  };

  return (
    <section className="flex flex-col gap-6" aria-labelledby="web-search-heading">
      <div className="flex flex-col gap-3">
        <div className="min-w-0">
          <h3 id="web-search-heading" className="text-base font-medium">
            Search provider
          </h3>
          <p className="text-sm text-muted-foreground">
            Web search adds up-to-date sources when drafting key points and teaching. It is optional — everything
            works without it.
          </p>
        </div>

        {provider.isPending && <p className="text-sm text-muted-foreground">Loading…</p>}
        {provider.isError && <p className="text-sm text-destructive">Could not load your web search provider.</p>}

        {provider.isSuccess && current && !changing && (
          <div className="flex flex-col gap-3 rounded-lg border p-3 sm:flex-row sm:items-center sm:p-4">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{info?.label ?? current.kind}</div>
              <div className="font-mono text-xs text-muted-foreground">Key {current.keyHint}</div>
              {!current.canRead && (
                <div className="text-xs text-muted-foreground">Snippets only — saved links are not read</div>
              )}
            </div>
            <div className="flex gap-2 sm:shrink-0">
              <Button variant="outline" size="sm" onClick={() => setChanging(true)}>
                Change
              </Button>
              <Button variant="outline" size="sm" onClick={() => setRemoving(true)}>
                Remove
              </Button>
            </div>
          </div>
        )}

        {provider.isSuccess && (!current || changing) && (
          <WebProviderForm
            current={current}
            onDone={() => setChanging(false)}
            onCancel={current ? () => setChanging(false) : undefined}
          />
        )}

        {provider.isSuccess && !current && (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
            No web search provider. Neukey will use only your saved sources and the model's own knowledge.
          </p>
        )}
      </div>

      <AlertDialog open={removing} onOpenChange={(next) => !next && !removePending && setRemoving(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove web search?</AlertDialogTitle>
            <AlertDialogDescription>
              Deleting {info?.label ?? "this provider"} removes its key from Neukey. Features will work without web
              sources.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removePending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={removePending}
              onClick={(e) => {
                e.preventDefault();
                void confirmRemove();
              }}
              className={buttonVariants({ variant: "destructive" })}
            >
              {removePending ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

type WebProviderFormProps = {
  /** The provider in use, when one is being changed. */
  current: WebProvider | null;
  onDone: () => void;
  onCancel?: () => void;
};

const field = "flex flex-col gap-1.5";

function WebProviderForm({ current, onDone, onCancel }: WebProviderFormProps) {
  const [kind, setKind] = useState<WebProviderKind | undefined>(current?.kind);
  const [apiKey, setApiKey] = useState("");
  const [rejected, setRejected] = useState<string | null>(null);
  const save = useSetWebProvider();
  const busy = save.isPending;
  const kindInfo = kind ? webProviderInfo(kind) : undefined;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!kind) return;
    setRejected(null);
    try {
      await save.mutateAsync({ kind, apiKey: apiKey.trim() });
      toast.success("Web search provider saved");
      onDone();
    } catch (err) {
      const message = await errorMessage(err, "Could not save the provider");
      if ((await errorCode(err)) === "web_provider_rejected") setRejected(message);
      else toast.error(message);
    }
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className={field}>
        <Label htmlFor="web-search-provider">Provider</Label>
        <Select value={kind} onValueChange={(v) => setKind(v as WebProviderKind)} disabled={busy}>
          <SelectTrigger id="web-search-provider" className="w-full">
            <SelectValue placeholder="Choose a provider">{kindInfo?.label}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {WEB_PROVIDERS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                <span className="flex flex-col">
                  <span>{p.label}</span>
                  <span className="text-xs text-muted-foreground">{p.description}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {kindInfo && !kindInfo.canRead && (
          <p className="text-xs text-muted-foreground">Snippets only — saved links are not read.</p>
        )}
      </div>

      <div className={field}>
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="web-search-key">API key</Label>
          {kindInfo && (
            <a
              href={kindInfo.docsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              Get a key
              <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
        </div>
        <Input
          id="web-search-key"
          type="password"
          autoComplete="off"
          maxLength={500}
          required
          placeholder="Paste the API key"
          value={apiKey}
          onChange={(e) => setApiKey(e.target.value)}
          disabled={busy}
        />
      </div>

      {rejected && (
        <p role="alert" className="text-sm text-destructive">
          {rejected}
        </p>
      )}

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy || !kind || apiKey.trim() === ""}>
          {busy ? "Checking key…" : "Save"}
        </Button>
      </div>
    </form>
  );
}

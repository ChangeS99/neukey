import { useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ChevronDown, ChevronRight, RotateCcw } from "lucide-react";
import type { GeneratedCover, GeneratedKeyPoint, KeyPointTreeItem, KpPriority } from "@/lib/api";
import { cn } from "@/lib/utils";

type GeneratedTreeFormProps = {
  items: GeneratedKeyPoint[];
  pending: boolean;
  onRegenerate: () => void;
  onAccept: (items: KeyPointTreeItem[]) => void;
};

type Row = {
  id: string;
  depth: number;
  title: string;
  description: string;
  priority?: KpPriority;
  covers?: GeneratedCover[];
  hasChildren: boolean;
};

/** Indent per depth, in px. Guide lines sit under the centre of each level's toggle. */
const INDENT = 20;

/** Flattens the tree in display order. An id is the index path, e.g. "0.2.1". */
function flatten(items: GeneratedKeyPoint[], prefix: number[] = []): Row[] {
  return items.flatMap((item, i) => {
    const path = [...prefix, i];
    return [
      {
        id: path.join("."),
        depth: prefix.length,
        title: item.title,
        description: item.description,
        priority: item.priority,
        covers: item.covers,
        hasChildren: item.children.length > 0,
      },
      ...flatten(item.children, path),
    ];
  });
}

/** Ids of the parents above `id`, from the top level down. */
function ancestorIds(id: string) {
  const parts = id.split(".");
  return parts.slice(0, -1).map((_, i) => parts.slice(0, i + 1).join("."));
}

/** Builds the tree of ticked nodes with trimmed titles. Unticked branches are dropped. */
function pickTicked(
  items: GeneratedKeyPoint[],
  checked: Record<string, boolean>,
  titles: Record<string, string>,
  prefix: number[] = [],
): KeyPointTreeItem[] {
  return items.flatMap((item, i) => {
    const path = [...prefix, i];
    const id = path.join(".");
    if (!checked[id]) return [];
    const description = item.description.trim();
    return [
      {
        title: titles[id].trim(),
        ...(description ? { description } : {}),
        ...(item.priority ? { priority: item.priority } : {}),
        ...(item.covers?.length ? { covers: item.covers } : {}),
        children: pickTicked(item.children, checked, titles, path),
      },
    ];
  });
}

/**
 * Generated key points as a checklist with editable titles. Unticking a key point
 * unticks its nested ones; ticking one ticks the path above it. Branches can be collapsed.
 */
export function GeneratedTreeForm({ items, pending, onRegenerate, onAccept }: GeneratedTreeFormProps) {
  const rows = useMemo(() => flatten(items), [items]);
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, true])),
  );
  const [titles, setTitles] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((r) => [r.id, r.title])),
  );
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const selected = rows.filter((r) => checked[r.id]);
  const blank = selected.some((r) => !titles[r.id].trim());
  const canAccept = selected.length > 0 && !blank && !pending;

  const parents = rows.filter((r) => r.hasChildren);
  const allCollapsed = parents.length > 0 && parents.every((p) => collapsed[p.id]);
  const visible = rows.filter((r) => !ancestorIds(r.id).some((a) => collapsed[a]));

  const toggle = (id: string, value: boolean) =>
    setChecked((prev) => {
      const next = { ...prev, [id]: value };
      if (value) {
        ancestorIds(id).forEach((a) => {
          next[a] = true;
        });
      } else {
        rows
          .filter((r) => r.id.startsWith(`${id}.`))
          .forEach((r) => {
            next[r.id] = false;
          });
      }
      return next;
    });

  const setAll = (value: boolean) => setChecked(Object.fromEntries(rows.map((r) => [r.id, value])));

  const toggleCollapsed = (id: string) => setCollapsed((prev) => ({ ...prev, [id]: !prev[id] }));

  const setAllCollapsed = (value: boolean) => setCollapsed(Object.fromEntries(parents.map((p) => [p.id, value])));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canAccept) onAccept(pickTicked(items, checked, titles));
  };

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3 text-sm">
        <div className="flex gap-3">
          <button type="button" onClick={() => setAll(true)} className="underline-offset-4 hover:underline">
            Select all
          </button>
          <button type="button" onClick={() => setAll(false)} className="underline-offset-4 hover:underline">
            Select none
          </button>
        </div>
        {parents.length > 0 && (
          <button
            type="button"
            onClick={() => setAllCollapsed(!allCollapsed)}
            className="underline-offset-4 hover:underline"
          >
            {allCollapsed ? "Expand all" : "Collapse all"}
          </button>
        )}
      </div>

      <ul className="max-h-[60vh] overflow-y-auto rounded-md border p-2">
        {visible.map((row) => (
          <li
            key={row.id}
            style={{ paddingLeft: row.depth * INDENT }}
            className={cn("relative flex items-start gap-1 py-1", !checked[row.id] && "opacity-50")}
          >
            {Array.from({ length: row.depth }, (_, d) => (
              <span
                key={d}
                aria-hidden
                className="pointer-events-none absolute inset-y-0 border-l"
                style={{ left: d * INDENT + 8 }}
              />
            ))}
            {row.hasChildren ? (
              <button
                type="button"
                onClick={() => toggleCollapsed(row.id)}
                aria-expanded={!collapsed[row.id]}
                aria-label={`${collapsed[row.id] ? "Expand" : "Collapse"} ${row.title}`}
                className="mt-2 flex size-4 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground"
              >
                {collapsed[row.id] ? (
                  <ChevronRight className="size-4" aria-hidden />
                ) : (
                  <ChevronDown className="size-4" aria-hidden />
                )}
              </button>
            ) : (
              <span aria-hidden className="mt-2 size-4 shrink-0" />
            )}
            <input
              type="checkbox"
              checked={!!checked[row.id]}
              onChange={(e) => toggle(row.id, e.target.checked)}
              aria-label={`Include ${row.title}`}
              className="mt-2 size-4 shrink-0 accent-primary"
            />
            <div className="min-w-0 flex-1">
              <input
                value={titles[row.id]}
                onChange={(e) => setTitles((t) => ({ ...t, [row.id]: e.target.value }))}
                maxLength={200}
                aria-label="Key point title"
                className="w-full rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium outline-none focus:border-input focus:bg-background"
              />
              {row.description && <p className="px-1 text-xs text-muted-foreground">{row.description}</p>}
              {row.covers && row.covers.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1 px-1">
                  {row.covers.map((c, idx) => (
                    <span
                      key={idx}
                      title={c.description || undefined}
                      className="rounded border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {c.title}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {blank && <p className="text-xs text-destructive">Every selected key point needs a title.</p>}

      <div className="mt-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onRegenerate}
          disabled={pending}
          className="inline-flex h-9 items-center gap-2 rounded-md border bg-background px-3 text-sm hover:bg-accent disabled:opacity-60"
        >
          <RotateCcw className="size-4" aria-hidden />
          Regenerate
        </button>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground">{selected.length} selected</span>
          <button
            type="submit"
            disabled={!canAccept}
            className="h-9 rounded-md bg-primary px-3 text-sm text-primary-foreground disabled:opacity-60"
          >
            Accept
          </button>
        </div>
      </div>
    </form>
  );
}

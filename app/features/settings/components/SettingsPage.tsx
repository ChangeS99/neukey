import { useEffect, useState } from "react";
import { Cpu, Globe, Laptop, Target } from "lucide-react";
import { ModelsSettings } from "@/features/ai/components/ModelsSettings";
import { ActiveSessionsSection } from "@/features/auth/components/ActiveSessionsSection";
import { WebSearchSettings } from "@/features/web-search/components/WebSearchSettings";
import { useSessionStore } from "@/lib/stores/session";
import { cn } from "@/lib/utils";
import { StudyGoalsSettings } from "./StudyGoalsSettings";

/** Settings sections, in menu order. Add new sections here. The id is the URL hash, e.g. /settings#models. */
const SECTIONS = [
  { id: "models", label: "Models", icon: Cpu, Component: ModelsSettings, adminOnly: true },
  { id: "web-search", label: "Web search", icon: Globe, Component: WebSearchSettings, adminOnly: true },
  { id: "study-goals", label: "Study goals", icon: Target, Component: StudyGoalsSettings, adminOnly: false },
  { id: "devices", label: "Active devices", icon: Laptop, Component: ActiveSessionsSection, adminOnly: false },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function sectionFromHash(hash: string, sections: readonly (typeof SECTIONS)[number][]): (typeof SECTIONS)[number] | undefined {
  const id = hash.replace(/^#/, "");
  return sections.find((section) => section.id === id);
}

/**
 * The settings page: a list of sections beside the open one. The open section follows the URL hash.
 * Workspace-wide sections (models, web search) are only shown to the admin; personal sections (active devices) are shown to everyone.
 */
export function SettingsPage() {
  const isAdmin = useSessionStore((s) => s.session?.user.isAdmin);
  const visibleSections = SECTIONS.filter((section) => !section.adminOnly || isAdmin !== false);

  // Starts on the first visible section so the server render matches; the hash is read after mount.
  const [activeId, setActiveId] = useState<SectionId>(visibleSections[0].id);

  useEffect(() => {
    const sync = () => {
      const section = sectionFromHash(window.location.hash, visibleSections);
      if (section) setActiveId(section.id);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [isAdmin]);

  const active = visibleSections.find((section) => section.id === activeId) ?? visibleSections[0];
  const ActiveComponent = active.Component;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:py-10">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="flex flex-col gap-6 md:flex-row md:gap-10">
        <nav aria-label="Settings sections" className="md:sticky md:top-6 md:w-48 md:shrink-0 md:self-start">
          <ul className="flex gap-1 overflow-x-auto md:flex-col">
            {visibleSections.map((section) => {
              const Icon = section.icon;
              const current = section.id === active.id;
              return (
                <li key={section.id}>
                  <a
                    href={`/settings#${section.id}`}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2 rounded-md px-3 py-2 text-sm whitespace-nowrap",
                      current ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                    {section.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
        <section id={active.id} aria-labelledby="settings-section-heading" className="min-w-0 flex-1">
          <h2 id="settings-section-heading" className="mb-6 text-lg font-semibold">
            {active.label}
          </h2>
          <ActiveComponent />
        </section>
      </div>
    </main>
  );
}

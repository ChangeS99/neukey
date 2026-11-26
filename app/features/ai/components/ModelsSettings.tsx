import { ModelsSection } from "./ModelsSection";
import { ProvidersSection } from "./ProvidersSection";

/** The Models settings panel: the user's provider keys and the model each feature uses. */
export function ModelsSettings() {
  return (
    <div className="flex flex-col gap-8">
      <ProvidersSection />
      <ModelsSection />
    </div>
  );
}

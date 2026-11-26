export type PanelKind = "link" | "image" | "inline-math" | "block-math";

/** What the insert/edit panel is currently asking for. `null` means closed. */
export type PanelRequest = {
  kind: PanelKind;
  /** Starting value (existing URL or LaTeX when editing). */
  value: string;
  apply: (value: string) => void;
  /** Present when editing something that already exists. */
  remove?: () => void;
};

export type OpenPanel = (request: PanelRequest) => void;

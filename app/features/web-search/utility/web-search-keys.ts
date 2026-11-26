export const webSearchKeys = {
  all: ["web-search"] as const,
  provider: () => [...webSearchKeys.all, "provider"] as const,
};

export const aiKeys = {
  all: ["ai"] as const,
  providers: () => [...aiKeys.all, "providers"] as const,
  /** Every models list, under one prefix. */
  models: () => [...aiKeys.all, "models"] as const,
  modelsOf: (providerId: string) => [...aiKeys.models(), providerId] as const,
  slots: () => [...aiKeys.all, "slots"] as const,
};

export const subjectKeys = {
  all: ["subjects"] as const,
  list: () => [...subjectKeys.all, "list"] as const,
  recent: () => [...subjectKeys.all, "recent"] as const,
};

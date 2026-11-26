export const treeKeys = {
  all: ["key-points"] as const,
  bySubject: (subjectId: string) => [...treeKeys.all, subjectId] as const,
};

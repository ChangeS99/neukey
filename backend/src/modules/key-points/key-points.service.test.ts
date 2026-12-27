import { describe, expect, test } from "bun:test";
import type { KeyPoint } from "./key-points.dto";
import { pathNodesTo, pathTo } from "./key-points.service";

const kp = (id: string, title: string, parentId: string | null = null): KeyPoint => ({
  id,
  subjectId: "subject-1",
  parentId,
  title,
  description: "",
  covers: [],
  priority: "standard",
  position: 0,
  createdAt: new Date(0),
});

const tree = [
  kp("root", "TypeScript"),
  kp("config", "Configuration", "root"),
  kp("tsconfig", "TSconfig", "config"),
  kp("other", "Other"),
];

describe("pathTo", () => {
  test("lists ancestor titles top first without the key point itself", () => {
    expect(pathTo(tree, "tsconfig")).toEqual(["TypeScript", "Configuration"]);
    expect(pathTo(tree, "other")).toEqual([]);
  });
});

describe("pathNodesTo", () => {
  test("returns the key point chain with ids from the root down", () => {
    expect(pathNodesTo(tree, "tsconfig")).toEqual([
      { id: "root", title: "TypeScript" },
      { id: "config", title: "Configuration" },
      { id: "tsconfig", title: "TSconfig" },
    ]);
  });

  test("returns just the key point when it is top level", () => {
    expect(pathNodesTo(tree, "other")).toEqual([{ id: "other", title: "Other" }]);
  });

  test("returns an empty chain for a missing key point", () => {
    expect(pathNodesTo(tree, "missing")).toEqual([]);
  });

  test("stops on a parent cycle", () => {
    const cyclic = [kp("a", "A", "b"), kp("b", "B", "a")];
    expect(pathNodesTo(cyclic, "a").map((n) => n.id)).toEqual(["b", "a"]);
  });
});

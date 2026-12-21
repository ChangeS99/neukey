import { describe, expect, test } from "bun:test";
import { z } from "zod";
import { llmFlashcardsJson, llmChecksJson } from "@/modules/flashcards/flashcards.dto";
import { llmCompressJudgeJson, llmTreeJson } from "@/modules/key-points/key-points.dto";
import { llmSubjectGuideJson } from "@/modules/subjects/subjects.dto";
import { checkpointJson, reviewCheckpointJson, teachingRecordJson } from "@/modules/teaching/teaching.dto";
import { anthropicJsonSchema, jsonSchema, type JsonSchemaSpec } from "./json-schema";
import { openAiResponseFormats } from "./openai.client";

const PRODUCTION_SCHEMAS: Record<string, JsonSchemaSpec> = {
  llmTreeJson,
  llmCompressJudgeJson,
  llmSubjectGuideJson,
  llmFlashcardsJson,
  llmChecksJson,
  teachingRecordJson,
  checkpointJson,
  reviewCheckpointJson,
};

type Node = Record<string, unknown>;

function walk(node: unknown, visit: (node: Node) => void): void {
  if (!node || typeof node !== "object" || Array.isArray(node)) return;
  visit(node as Node);
  const record = node as Node;
  if (record.properties && typeof record.properties === "object") {
    for (const child of Object.values(record.properties as Record<string, unknown>)) walk(child, visit);
  }
  if (record.items) walk(record.items, visit);
  if (Array.isArray(record.anyOf)) for (const branch of record.anyOf) walk(branch, visit);
}

describe("jsonSchema", () => {
  test("closes objects, requires every field and turns nullables into anyOf", () => {
    const schema = jsonSchema(
      "test",
      z.object({ name: z.string(), note: z.string().nullable(), tags: z.array(z.string()) }),
    );
    expect(schema.name).toBe("test");
    expect(schema.schema).toEqual({
      type: "object",
      properties: {
        name: { type: "string" },
        note: { anyOf: [{ type: "string" }, { type: "null" }] },
        tags: { type: "array", items: { type: "string" } },
      },
      required: ["name", "note", "tags"],
      additionalProperties: false,
    });
  });

  test("flattens nested anyOf from a nullable union", () => {
    const schema = jsonSchema(
      "test",
      z.object({
        value: z
          .union([z.object({ type: z.enum(["a"]), x: z.string() }), z.object({ type: z.enum(["b"]), y: z.string() })])
          .nullable(),
      }),
    );
    const value = (schema.schema.properties as Record<string, Node>).value!;
    expect(Array.isArray(value.anyOf)).toBe(true);
    expect((value.anyOf as Node[]).some((branch) => branch.type === "null")).toBe(true);
    expect((value.anyOf as Node[]).some((branch) => Array.isArray(branch.anyOf))).toBe(false);
  });

  test("every production reply schema is strict, non-recursive and free of oneOf", () => {
    for (const [name, spec] of Object.entries(PRODUCTION_SCHEMAS)) {
      walk(spec.schema, (node) => {
        expect(node.$schema, name).toBeUndefined();
        expect(node.$defs, name).toBeUndefined();
        expect(node.$ref, name).toBeUndefined();
        expect(node.oneOf, name).toBeUndefined();
        if (node.type === "object" || node.properties) {
          expect(node.additionalProperties, name).toBe(false);
          expect(node.required, name).toEqual(Object.keys((node.properties as Node) ?? {}));
        }
      });
    }
  });

  test("anthropic schemas drop constraints and unsupported keywords", () => {
    const spec = jsonSchema(
      "test",
      z.object({
        text: z.string().min(1).max(10),
        count: z.number().int().min(0),
        tags: z.array(z.string()).max(3),
      }),
    );
    const schema = anthropicJsonSchema(spec);
    walk(schema, (node) => {
      expect(node.$schema).toBeUndefined();
      expect(node.minLength).toBeUndefined();
      expect(node.maxLength).toBeUndefined();
      expect(node.minimum).toBeUndefined();
      expect(node.maximum).toBeUndefined();
      expect(node.maxItems).toBeUndefined();
    });
    expect((schema.properties as Record<string, Node>).text).toEqual({ type: "string" });
  });

  test("anthropic versions of the production schemas stay strict", () => {
    for (const [name, spec] of Object.entries(PRODUCTION_SCHEMAS)) {
      walk(anthropicJsonSchema(spec), (node) => {
        expect(node.oneOf, name).toBeUndefined();
        if (node.type === "object" || node.properties) expect(node.additionalProperties, name).toBe(false);
      });
    }
  });
});

describe("openAiResponseFormats", () => {
  const schema = checkpointJson;

  test("no response format for a plain text reply", () => {
    expect(openAiResponseFormats("openai", undefined)).toEqual([undefined]);
  });

  test("OpenAI and Gemini try strict structured outputs, then JSON mode, then plain", () => {
    for (const kind of ["openai", "gemini"] as const) {
      expect(openAiResponseFormats(kind, { kind: "checkpoint", schema })).toEqual([
        { type: "json_schema", json_schema: { name: "checkpoint", strict: true, schema: schema.schema } },
        { type: "json_object" },
        undefined,
      ]);
    }
  });

  test("compatible providers try non-strict structured outputs first", () => {
    expect(openAiResponseFormats("compatible", { kind: "checkpoint", schema })).toEqual([
      { type: "json_schema", json_schema: { name: "checkpoint", strict: false, schema: schema.schema } },
      { type: "json_object" },
      undefined,
    ]);
  });

  test("OpenCode gateways use JSON mode only", () => {
    for (const kind of ["opencode", "opencode_go"] as const) {
      expect(openAiResponseFormats(kind, { kind: "checkpoint", schema })).toEqual([{ type: "json_object" }, undefined]);
    }
  });

  test("a JSON request without a schema still asks for JSON mode", () => {
    expect(openAiResponseFormats("openai", { kind: "checkpoint" })).toEqual([{ type: "json_object" }, undefined]);
  });
});

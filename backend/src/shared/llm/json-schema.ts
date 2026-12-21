import { z } from "zod";

/** A named JSON Schema for a JSON-only LLM reply. */
export type JsonSchemaSpec = { name: string; schema: Record<string, unknown> };

type JsonObject = Record<string, unknown>;

const isObject = (value: unknown): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * Converts a plain Zod reply schema to a strict JSON Schema shared by the providers: draft-7,
 * every object closed, and every property required. Optional properties become nullable unions.
 */
export function jsonSchema(name: string, schema: z.ZodType): JsonSchemaSpec {
  const raw = z.toJSONSchema(schema, { target: "draft-7", reused: "inline" }) as JsonObject;
  return { name, schema: normalize(raw) };
}

function makeNullable(schema: JsonObject): JsonObject {
  const { description, title, ...rest } = schema;
  const annotated = description !== undefined || title !== undefined ? { ...(title !== undefined ? { title } : {}), ...(description !== undefined ? { description } : {}) } : {};
  return { ...annotated, anyOf: [rest, { type: "null" }] };
}

function normalize(node: JsonObject): JsonObject {
  let out: JsonObject = {};
  for (const [key, value] of Object.entries(node)) {
    if (key === "$schema" || key === "$id" || key === "default") continue;
    if (key === "properties" && isObject(value)) {
      out.properties = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, isObject(v) ? normalize(v) : v]));
    } else if (key === "items" && isObject(value)) {
      out.items = normalize(value);
    } else if ((key === "anyOf" || key === "oneOf") && Array.isArray(value)) {
      // Anthropic and Gemini reject oneOf; anyOf is supported by all providers.
      const branches = value.flatMap((v) => {
        const branch = isObject(v) ? normalize(v) : v;
        return isObject(branch) && Array.isArray(branch.anyOf) && Object.keys(branch).length === 1 ? (branch.anyOf as unknown[]) : [branch];
      });
      const existing = Array.isArray(out.anyOf) ? (out.anyOf as unknown[]) : [];
      out.anyOf = [...existing, ...branches];
    } else if (key === "$defs" && isObject(value)) {
      out.$defs = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, isObject(v) ? normalize(v) : v]));
    } else {
      out[key] = value;
    }
  }

  if (Array.isArray(out.type) && out.type.length > 1) {
    const types = out.type.filter((t): t is string => typeof t === "string");
    const { type: _type, properties, required: _required, additionalProperties: _additionalProperties, items, ...rest } = out;
    out = {
      ...rest,
      anyOf: types.map((t) =>
        normalize({
          type: t,
          ...(t === "object" && isObject(properties) ? { properties, required: _required, additionalProperties: false } : {}),
          ...(t === "array" && items !== undefined ? { items } : {}),
        }),
      ),
    };
  } else if (Array.isArray(out.type) && out.type.length === 1) {
    out.type = out.type[0];
  }

  if (out.type === "object" || isObject(out.properties)) {
    const properties = isObject(out.properties) ? out.properties : {};
    const required = new Set(Array.isArray(out.required) ? out.required.filter((k): k is string => typeof k === "string") : []);
    for (const [key, property] of Object.entries(properties)) {
      if (!required.has(key) && isObject(property)) properties[key] = makeNullable(property);
    }
    out.properties = properties;
    out.additionalProperties = false;
    out.required = Object.keys(properties);
  }
  return out;
}

const ANTHROPIC_STRING_FORMATS = new Set(["date-time", "time", "date", "duration", "email", "hostname", "uri", "ipv4", "ipv6", "uuid"]);

/** JSON Schema keywords Claude's structured outputs do not accept; their constraints stay in the prompt. */
const ANTHROPIC_DROPPED_KEYWORDS = new Set([
  "$schema",
  "$id",
  "default",
  "minLength",
  "maxLength",
  "pattern",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
  "maxItems",
  "uniqueItems",
  "minProperties",
  "maxProperties",
]);

/** Strips keywords Claude rejects from a normalized schema, keeping the subset Anthropic structured outputs support. */
export function anthropicJsonSchema(spec: JsonSchemaSpec): Record<string, unknown> {
  return sanitizeForAnthropic(spec.schema);
}

function sanitizeForAnthropic(node: JsonObject): JsonObject {
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(node)) {
    if (ANTHROPIC_DROPPED_KEYWORDS.has(key)) continue;
    if (key === "format") {
      if (typeof value === "string" && ANTHROPIC_STRING_FORMATS.has(value)) out.format = value;
      continue;
    }
    if (key === "minItems") {
      if (value === 0 || value === 1) out.minItems = value;
      continue;
    }
    if (key === "additionalProperties") {
      if (value === false) out.additionalProperties = false;
      continue;
    }
    if (key === "properties" && isObject(value)) {
      out.properties = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, isObject(v) ? sanitizeForAnthropic(v) : v]));
    } else if (key === "items" && isObject(value)) {
      out.items = sanitizeForAnthropic(value);
    } else if ((key === "anyOf" || key === "oneOf") && Array.isArray(value)) {
      out.anyOf = value.map((v) => (isObject(v) ? sanitizeForAnthropic(v) : v));
    } else if (key === "$defs" && isObject(value)) {
      out.$defs = Object.fromEntries(Object.entries(value).map(([k, v]) => [k, isObject(v) ? sanitizeForAnthropic(v) : v]));
    } else {
      out[key] = value;
    }
  }
  return out;
}

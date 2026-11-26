import { z } from "zod";
import { BadRequestError } from "../errors";
import type { AppContext } from "./app-env";

const uuid = z.string().uuid();

/** Reads a path parameter that must be a UUID; anything else is a 400, not a database error. */
export function uuidParam(c: AppContext, name: string): string {
  const parsed = uuid.safeParse(c.req.param(name));
  if (!parsed.success) throw new BadRequestError(`Invalid ${name}`);
  return parsed.data;
}

export async function jsonBody<T>(c: AppContext, schema: z.ZodType<T>): Promise<T> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw new BadRequestError("Request body must be valid JSON");
  }
  return schema.parse(raw);
}

/** Like `jsonBody`, but an empty body is treated as `{}` so the schema's defaults apply. */
export async function optionalJsonBody<T>(c: AppContext, schema: z.ZodType<T>): Promise<T> {
  const text = await c.req.text();
  if (text.trim() === "") return schema.parse({});
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BadRequestError("Request body must be valid JSON");
  }
  return schema.parse(raw);
}

/** Parses the query string with a zod schema; failures become a 400 validation error. */
export function queryParams<T>(c: AppContext, schema: z.ZodType<T>): T {
  return schema.parse(c.req.query());
}

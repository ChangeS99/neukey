import { describe, expect, test } from "bun:test";
import { Hono } from "hono";
import type { AppEnv } from "../http/app-env";
import { HttpError } from "../errors/http-error";
import { createAdminGuard } from "./admin-guard";

function appFor(userId: string) {
  const app = new Hono<AppEnv>();
  app.onError((err, c) => c.json({ code: err instanceof HttpError ? err.code : "error" }, err instanceof HttpError ? err.status : 500));
  app.use("*", async (c, next) => {
    c.set("userId", userId);
    await next();
  });
  app.use("*", createAdminGuard({ is: async (id) => id === "admin" }));
  app.get("/", (c) => c.text("ok"));
  return app;
}

describe("createAdminGuard", () => {
  test("lets the admin through", async () => {
    const res = await appFor("admin").request("/");
    expect(res.status).toBe(200);
  });

  test("refuses everyone else with 403", async () => {
    const res = await appFor("someone").request("/");
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: "forbidden" });
  });
});

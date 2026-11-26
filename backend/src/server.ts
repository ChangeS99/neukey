import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { buildContainer } from "./container/container";
import { createDatabase } from "./database/client";

const env = loadEnv();
const { db, close } = createDatabase(env.DATABASE_URL);
const app = createApp(buildContainer(env, db));

const server = Bun.serve({ port: env.PORT, fetch: app.fetch, idleTimeout: 120 });
console.log(`Neukey API listening on http://localhost:${server.port}`);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, async () => {
    await server.stop();
    await close();
    process.exit(0);
  });
}

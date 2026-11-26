import vike from "@vikejs/hono";
import { Hono } from "hono";

const apiTarget = (process.env.API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

function getApp() {
  const app = new Hono();

  // Proxy /api/* to the backend service so browser requests stay same-origin in production.
  app.all("/api/*", async (c) => {
    const incomingUrl = new URL(c.req.url);
    const targetUrl = `${apiTarget}${incomingUrl.pathname}${incomingUrl.search}`;

    const headers = new Headers(c.req.raw.headers);
    headers.delete("host");

    const method = c.req.method;
    const hasBody = method !== "GET" && method !== "HEAD";

    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body: hasBody ? c.req.raw.body : undefined,
      // @ts-expect-error Node/Bun fetch supports duplex for streaming request bodies.
      duplex: hasBody ? "half" : undefined,
    });

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("content-length");
    responseHeaders.delete("transfer-encoding");

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  });

  vike(app);

  return app;
}

export const app = getApp();

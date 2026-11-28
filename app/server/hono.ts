import vike from "@vikejs/hono";
import { Hono } from "hono";

const apiTarget = (process.env.API_URL ?? "http://localhost:4000").replace(/\/+$/, "");

// RFC 9110 hop-by-hop headers + `expect` (rejected by Node undici fetch) must not be forwarded by a proxy.
const STRIPPED_REQUEST_HEADERS = [
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "proxy-connection",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "expect",
];

function buildUpstreamHeaders(rawHeaders: Headers): Headers {
  const headers = new Headers(rawHeaders);
  const connection = headers.get("connection");
  if (connection) {
    for (const token of connection.split(",")) {
      const name = token.trim().toLowerCase();
      if (name) headers.delete(name);
    }
  }
  for (const name of STRIPPED_REQUEST_HEADERS) headers.delete(name);
  return headers;
}

function getApp() {
  const app = new Hono();

  // Proxy /api/* to the backend service so browser requests stay same-origin in production.
  app.all("/api/*", async (c) => {
    const incomingUrl = new URL(c.req.url);
    const targetUrl = `${apiTarget}${incomingUrl.pathname}${incomingUrl.search}`;

    const headers = buildUpstreamHeaders(c.req.raw.headers);

    const method = c.req.method;
    const hasBody = method !== "GET" && method !== "HEAD";

    let upstream: Response;
    try {
      upstream = await fetch(targetUrl, {
        method,
        headers,
        body: hasBody ? c.req.raw.body : undefined,
        // @ts-expect-error Node/Bun fetch supports duplex for streaming request bodies.
        duplex: hasBody ? "half" : undefined,
      });
    } catch (err) {
      console.error("[api-proxy] upstream fetch failed:", err);
      return c.json({ error: { code: "bad_gateway", message: "Upstream API request failed" } }, 502);
    }

    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("connection");
    responseHeaders.delete("keep-alive");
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

import vike from "vike/plugin";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [vike(), react(), tailwindcss()],
  // The browser calls /api; in dev Vite forwards it to the backend, so there is no CORS to configure.
  server: { proxy: { "/api": process.env.API_URL ?? "http://localhost:4000" } },
  resolve: { alias: { "@": new URL("./", import.meta.url).pathname } },
});

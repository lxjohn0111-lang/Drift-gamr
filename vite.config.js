import { defineConfig } from "vite";

export default defineConfig({
  base: "./", // dist/ works from any folder on a web server
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    target: "esnext",
    chunkSizeWarningLimit: 2500,
  },
});

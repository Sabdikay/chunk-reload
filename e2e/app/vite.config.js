import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    rollupOptions: {
      input: ["index.html", "version.html"].map((file) => resolve(import.meta.dirname, file)),
    },
  },
});

import { defineConfig } from "vite";
import { resolve } from "node:path";

export default defineConfig({
  esbuild: { supported: { "optional-chain": true } },
  build: {
    lib: {
      entry: resolve(__dirname, "src/observer/index.ts"),
      formats: ["iife"],
      name: "AccessLintObserver",
      fileName: () => "observe.iife.js",
    },
    emptyOutDir: false,
  },
  resolve: {
    alias: {
      "@accesslint/core": resolve(__dirname, "src/index.ts"),
    },
  },
});

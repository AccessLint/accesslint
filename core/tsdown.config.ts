import { defineConfig } from "tsdown";

const shared = {
  format: ["esm", "cjs"] as const,
  platform: "neutral" as const,
  fixedExtension: false,
  dts: true,
  treeshake: true,
  outputOptions: { comments: { jsdoc: false } },
  // publint/attw run after the vite iife build via the package.json script chain,
  // so the complete dist/ (including dist/index.iife.js) is validated.
};

export default defineConfig([
  { ...shared, entry: ["./src/index.ts"] },
  {
    ...shared,
    entry: { observe: "./src/observer/index.ts" },
    deps: { neverBundle: ["@accesslint/core"] },
  },
]);

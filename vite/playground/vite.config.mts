import accesslint from "@accesslint/vite";
import { defineConfig } from "vite";

export default defineConfig({
  devtools: { apply: "serve" },
  plugins: [accesslint()],
});

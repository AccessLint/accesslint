import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

if (!process.env.BENCH_AXE_DIR) {
  execFileSync(
    "npm",
    [
      "install",
      "--prefix",
      "results",
      "--no-save",
      "--ignore-scripts",
      "--no-package-lock",
      "--no-audit",
      "--no-fund",
      "--prefer-online",
      "axe-core@latest",
    ],
    { stdio: "inherit" },
  );
  process.env.BENCH_AXE_DIR = "results/node_modules/axe-core";
}

const manifest = resolve(process.env.BENCH_AXE_DIR, "package.json");
console.log("Using axe-core " + JSON.parse(readFileSync(manifest, "utf8")).version);

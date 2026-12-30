import { ensure, installChrome, stop } from "@accesslint/chrome";
import { defineCommand } from "citty";
import { cdpPort, cdpPortArg, deprecated, outputArgs, printResult } from "./options.js";

const installCommand = defineCommand({
  meta: { name: "install", description: "Cache Chrome for Testing for standalone scans" },
  args: outputArgs,
  async run({ args }) {
    const installation = await installChrome();
    const { cached, buildId, executablePath } = installation;
    printResult(
      args,
      { ok: true, ...installation },
      `${cached ? "Using cached" : "Installed"} Chrome for Testing ${buildId} at ${executablePath}`,
    );
  },
});

export const browserCommand = defineCommand({
  meta: { name: "browser", description: "Set up Chrome for standalone scans" },
  subCommands: { install: installCommand },
});

const browserArgs = {
  ...outputArgs,
  format: { ...outputArgs.format, default: "json" },
  "cdp-port": cdpPortArg,
} as const;

const ensureCommand = defineCommand({
  meta: { name: "ensure", description: "Deprecated. Find or start a persistent Chrome session" },
  args: {
    ...browserArgs,
    headed: { type: "boolean", description: "Launch a visible browser" },
    download: { type: "boolean", description: "Download Chrome for Testing if Chrome is missing" },
  },
  async run({ args }) {
    deprecated(
      "accesslint browser ensure",
      "accesslint scan directly or accesslint browser install to download Chrome for Testing",
    );
    const browser = await ensure({
      port: cdpPort(args["cdp-port"]),
      headed: args.headed,
      download: args.download,
    });
    printResult(args, browser, `${browser.mode} Chrome at ${browser.host}:${browser.port}`);
  },
});
const stopCommand = defineCommand({
  meta: { name: "stop", description: "Deprecated. Stop Chrome instances started by AccessLint" },
  args: {
    ...browserArgs,
    all: { type: "boolean", description: "Stop all managed instances" },
  },
  async run({ args }) {
    console.error(
      "Deprecated: accesslint browser stop. Standalone scans close Chrome automatically.",
    );
    if (args.all && args["cdp-port"]) throw new Error("Choose --all or --cdp-port");
    const stopped = await stop({ port: cdpPort(args["cdp-port"]), all: args.all });
    printResult(args, { ok: true, stopped }, `Stopped ${stopped.length} managed Chrome instances.`);
  },
});
export const legacyBrowserCommands = { ensure: ensureCommand, stop: stopCommand };

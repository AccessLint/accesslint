import assert from "node:assert/strict";
import { appendFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createProbe } from "./probe.mjs";

const [checkout, task, version] = process.argv.slice(2);
if (!checkout || !["invoice", "alerts"].includes(task) || !["broken", "fixed"].includes(version))
  throw new Error("Usage: node run.mjs CHECKOUT invoice|alerts broken|fixed");
if (process.platform !== "win32" || process.env.RUNNER_ENVIRONMENT !== "github-hosted")
  throw new Error("Run only on a disposable GitHub-hosted Windows runner");

const moduleAt = (path) =>
  import(pathToFileURL(resolve(checkout, "packages/voiceover-session", path)).href);
const { windowsPage } = await import("../companion.mjs");
const { windowsSession } = await moduleAt("windows/desktop.mjs");
const { runSession } = await moduleAt("nvda.mjs");
const { previewRelay } = await moduleAt("test/preview-relay.mjs");
const relay = await previewRelay(Buffer.from(windowsPage(task, version === "broken")));
try {
  let browser;
  const probe = createProbe(task, async () => {
    const page = browser.contexts()[0].pages()[0];
    return page.evaluate(() => window.snapshot());
  });
  const signal = AbortSignal.timeout(120000);
  const lease = await relay.claim(signal, probe.worker);
  const session = await windowsSession();
  await runSession(lease, signal, {
    ...session,
    async launch() {
      browser = await session.launch();
      return browser;
    },
  });
  const report = probe.report();
  const result = {
    reader: "NVDA",
    chrome: browser.version(),
    revision: process.env.GITHUB_SHA,
    labRevision: process.env.LAB_REVISION,
    run: process.env.GITHUB_RUN_ID,
    attempt: process.env.GITHUB_RUN_ATTEMPT,
    version,
    ...report,
  };
  console.log(JSON.stringify(result));
  if (process.env.NVDA_REPORT) {
    await writeFile(process.env.NVDA_REPORT, JSON.stringify(result, null, 2) + "\n");
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    const rows = report.steps.map(({ command, receipt }) => {
      const speech = (receipt.speech ?? "(no speech)").replaceAll("|", "&#124;");
      return `| ${command.kind} | ${receipt.focus} | ${speech} |`;
    });
    await appendFile(
      process.env.GITHUB_STEP_SUMMARY,
      [
        `### ${task} · ${version} · ${report.speechFinding}`,
        "",
        "| Command | Chrome focus | NVDA speech log |",
        "| --- | --- | --- |",
        ...rows,
        "",
        `Application value **${report.application.value}** after ${report.application.actions} changes. Cleanup ${report.cleanup.status}.`,
        "",
      ].join("\n"),
    );
  }
  if (report.speechFinding === "inconclusive") process.exitCode = 2;
  else
    assert.equal(
      report.speechFinding,
      version === "fixed" ? "clear" : task === "invoice" ? "ambiguous" : "contradictory",
    );
} finally {
  relay.close();
}

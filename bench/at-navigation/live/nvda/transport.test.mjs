import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { windowsPage } from "../companion.mjs";
import { createProbe } from "./probe.mjs";

const checkout = process.env.NVDA_CHECKOUT;
const moduleAt = (file) =>
  import(pathToFileURL(resolve(checkout, "packages/voiceover-session", file)).href);

for (const task of ["invoice", "alerts"]) {
  for (const broken of [false, true]) {
    test(
      "Windows session loop with local Chromium and silent reader, " + task + " broken=" + broken,
      { skip: !checkout },
      async () => {
        const { previewRelay } = await moduleAt("test/preview-relay.mjs");
        const { runSession } = await moduleAt("nvda.mjs");
        const relay = await previewRelay(Buffer.from(windowsPage(task, broken)));
        let browser;
        let reading = false;
        const page = () => browser.contexts()[0].pages()[0];
        const probe = createProbe(task, () => page().evaluate(() => window.snapshot()));
        try {
          const signal = AbortSignal.timeout(30000);
          const lease = await relay.claim(signal, probe.worker);
          await runSession(lease, signal, {
            launch: async () => (browser = await chromium.launch()),
            pause: async () => {},
            desktop: {
              attach() {},
              check() {},
              close() {},
              verifyEmpty() {
                assert.ok(!reading && !browser?.isConnected());
              },
            },
            reader: {
              start() {
                reading = true;
              },
              stop() {
                reading = false;
              },
              clearSpokenPhraseLog() {},
              keyboardCommands: { reportCurrentFocus: "report" },
              perform(key) {
                assert.equal(key, "report");
              },
              press: (key) => page().keyboard.press(key),
              spokenPhraseLog: () => [],
            },
          });
          const report = probe.report();
          assert.equal(report.speechFinding, "inconclusive");
          assert.ok(report.steps.every((step) => step.receipt.speech === null));
          assert.ok(relay.requests.includes("/reading-list"));
          assert.ok(!reading && !browser.isConnected());
        } finally {
          await browser?.close();
          relay.close();
        }
      },
    );
  }
}

import assert from "node:assert/strict";
import { resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { createProbe } from "./probe.mjs";

const checkout = process.env.NVDA_CHECKOUT;
const parse = checkout
  ? (await import(pathToFileURL(resolve(checkout, "packages/voiceover-session/nvda.mjs")).href))
      .parse
  : undefined;

const completed = {
  failed: false,
  cleanup: { status: "verified", browser: "closed", nvda: "stopped" },
};

async function exercise(task, samples, options = {}) {
  const invoice = task === "invoice";
  const expected = invoice ? ["tab", "tab"] : ["tab", "toggle", "read"];
  const probe = createProbe(
    task,
    () => options.state ?? (invoice ? { actions: 0, value: "none" } : { actions: 1, value: "on" }),
  );
  let reply = await probe.worker.poll({ ready: true });
  const seen = new Set();
  for (const [index, speech] of samples.entries()) {
    const { commandId, command } = reply;
    assert.deepEqual(command, { kind: expected[index] });
    if (parse) assert.deepEqual(parse(command), command);
    assert.ok(!seen.has(commandId));
    seen.add(commandId);
    const receipt = {
      dispatch: "sent",
      outcome: speech === null ? "completed" : "observed",
      focus: invoice && index === 1 ? "slot-b" : "slot-a",
      speech,
      ...(invoice ? {} : { checked: index > 0 }),
    };
    reply = await probe.worker.poll({ ready: true, commandId, receipt });
  }
  assert.deepEqual(reply, { action: "close" });
  await probe.worker.finish(options.finish ?? completed);
  return probe.report();
}

test("invoice samples distinguish generic from month-specific previews without activation", async () => {
  const ambiguous = await exercise("invoice", ["Preview, button", "Preview, button"]);
  const clear = await exercise("invoice", [
    "Preview April statement, button",
    "Preview May statement, button",
  ]);
  assert.equal(ambiguous.speechFinding, "ambiguous");
  assert.equal(clear.speechFinding, "clear");
});

const change = ["Departure alerts, check box, not checked", "checked"];
test("one checkbox change followed by read can surface contradictory speech", async () => {
  const broken = await exercise("alerts", [...change, "Departure alerts off, check box, checked"]);
  const fixed = await exercise("alerts", [...change, "Departure alerts, check box, checked"]);
  assert.equal(broken.speechFinding, "contradictory");
  assert.equal(fixed.speechFinding, "clear");
  assert.deepEqual(broken.application, fixed.application);
});

test("application state cannot fill in missing speech", async () => {
  const result = await exercise("alerts", [...change, null]);
  assert.equal(result.speechFinding, "inconclusive");
  assert.equal(result.application.value, "on");
});

test("an unexpected focus target or blocked command never advances to a toggle", async () => {
  for (const receipt of [
    { dispatch: "not-sent", outcome: "blocked" },
    { dispatch: "sent", outcome: "observed", speech: "Button", focus: "slot-b", checked: false },
  ]) {
    const { worker } = createProbe("alerts", () => assert.fail());
    const { commandId } = await worker.poll({ ready: true });
    await assert.rejects(worker.poll({ ready: true, commandId, receipt }));
  }
});

test("unexpected app changes and unverified cleanup invalidate the run", async () => {
  await assert.rejects(
    exercise("invoice", ["Preview", "Preview"], { state: { actions: 1, value: "April" } }),
  );
  await assert.rejects(
    exercise("invoice", ["Preview", "Preview"], {
      finish: { failed: false, cleanup: { status: "unverified" } },
    }),
  );
});

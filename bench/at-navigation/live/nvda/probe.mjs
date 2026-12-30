import assert from "node:assert/strict";

const plans = {
  invoice: [
    ["tab", "slot-a"],
    ["tab", "slot-b"],
  ],
  alerts: [
    ["tab", "slot-a", false],
    ["toggle", "slot-a", true],
    ["read", "slot-a", true],
  ],
};

function classify(task, steps) {
  const speech = steps.map((step) => step.receipt.speech);
  if (speech.some((text) => !text?.trim())) return "inconclusive";
  if (task === "invoice") {
    const [first, second] = speech;
    if (/preview april statement/i.test(first) && /preview may statement/i.test(second))
      return "clear";
    if (speech.every((text) => /\bpreview\b/i.test(text) && !/\b(april|may)\b/i.test(text)))
      return "ambiguous";
  } else {
    const read = speech.at(-1);
    if (!/departure alerts/i.test(read) || !/\bchecked\b/i.test(read) || /not checked/i.test(read))
      return "inconclusive";
    return /departure alerts off/i.test(read) ? "contradictory" : "clear";
  }
  return "inconclusive";
}

export function createProbe(task, snapshot) {
  assert.ok(Object.hasOwn(plans, task));
  const plan = plans[task];
  const steps = [];
  let application;
  let finished;
  const worker = {
    async poll({ ready, commandId, receipt, preview, navigate }) {
      assert.ok(ready && !preview && !navigate);
      if (steps.length) {
        const step = steps.at(-1);
        assert.equal(commandId, step.commandId);
        step.receipt = receipt;
        assert.equal(receipt.dispatch, "sent");
        assert.equal(receipt.outcome, receipt.speech === null ? "completed" : "observed");
        const [, focus, checked] = plan[steps.length - 1];
        assert.equal(receipt.focus, focus);
        assert.equal(receipt.checked, checked);
      }
      if (steps.length === plan.length) {
        application = await snapshot();
        return { action: "close" };
      }
      const command = { kind: plan[steps.length][0] };
      const step = { commandId: task + "-" + (steps.length + 1), command };
      steps.push(step);
      return { action: "command", ...step };
    },
    async finish(result) {
      finished = result;
    },
  };
  function report() {
    assert.deepEqual(finished, {
      failed: false,
      cleanup: { status: "verified", browser: "closed", nvda: "stopped" },
    });
    assert.equal(application?.actions, task === "invoice" ? 0 : 1);
    assert.equal(application.value, task === "invoice" ? "none" : "on");
    return {
      task,
      steps,
      speechFinding: classify(task, steps),
      application,
      cleanup: finished.cleanup,
    };
  }
  return { worker, report };
}

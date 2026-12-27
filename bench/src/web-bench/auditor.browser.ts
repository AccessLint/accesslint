import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { chromium } from "playwright";
import { auditSite } from "./auditor.js";

test("evidence preserves individual findings and reviews without changing violation counts", async (t) => {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const origin = "https://example.test";
  await context.route("**/*", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><title>Audit</title>
        <meta name="viewport" content="maximum-scale=1,user-scalable=no">
        <main><h1>Example</h1><h2 id="empty"></h2>
        <p id="gradient" style="color:#aaa;background:linear-gradient(#fff,#eee)">Text</p>
        <img id="photo" src="data:," width="100" height="100"></main></html>`,
    }),
  );
  const normal = await auditSite(context, origin, 1, 15000);
  const result = await auditSite(context, origin, 1, 15000, true);
  assert.equal(normal.evidence, undefined);
  assert.equal(result.status, "ok", result.error);
  assert.deepEqual(result.ruleCounts, normal.ruleCounts);
  assert.deepEqual(result.criteriaDetail, normal.criteriaDetail);
  const evidence = result.evidence;
  assert.ok(evidence);
  assert.equal(evidence.url, origin + "/");
  assert.equal(result.evidenceEnabled, true);
  assert.equal(normal.evidenceEnabled, false);
  assert.deepEqual(result.unresolvedNodes, { axe: 0, accesslint: 0 });
  assert.equal(evidence.axeViolations.length, result.axeViolationCount);
  assert.equal(evidence.alViolations.length, result.alViolationCount);
  assert.deepEqual(evidence.alSkippedRules, []);
  assert.equal(result.ruleCounts?.axe["empty-heading"], 1);
  assert.equal(result.ruleCounts?.accesslint["distinguishable/meta-viewport"], 2);
  const heading = evidence.axeViolations.find((node) => node.ruleId === "empty-heading");
  assert.ok(heading?.elementId);
  assert.deepEqual(heading.target, ["#empty"]);
  assert.match(heading.html, /<h2/);
  assert.ok(heading.message);
  const match = evidence.alViolations.find((node) => node.ruleId === "navigable/empty-heading");
  assert.equal(match?.elementId, heading.elementId);
  const review = evidence.axeIncomplete.find((node) => node.ruleId === "color-contrast");
  assert.deepEqual(review?.target, ["#gradient"]);
  assert.equal(review?.visible, true);
  assert.ok(!result.axeWcagCriteria.includes("1.4.3"));
  const viewport = result.criteriaDetail.find((detail) => detail.criterion === "1.4.4");
  assert.equal(viewport?.axeElementCount, 1);
  assert.equal(viewport?.alElementCount, 1);
  assert.equal(viewport?.elementIntersection, 1);
  assert.equal(viewport?.alNodeCount, 2);
});

async function auditChangingPage(
  t: TestContext,
  {
    axeFirst = true,
    onReady = "",
    afterAxe = "",
    evidence = false,
    redirectStatus = 200,
    redirectDelay = 0,
  } = {},
) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  const calls: string[] = [];
  context.on("console", (message) => {
    if (message.text().startsWith("audit:")) calls.push(message.text().slice(6));
  });
  await context.route("**/*", async (route) => {
    if (redirectDelay && route.request().url().endsWith("/ready")) {
      await new Promise((resolve) => setTimeout(resolve, redirectDelay));
    }
    await route.fulfill({
      status: route.request().url().endsWith("/ready") ? redirectStatus : 200,
      contentType: "text/html",
      body: `<!doctype html><html lang="en"><title>Audit</title>
        <main><h1>Example</h1><h2 id="empty"></h2></main>
        <script>
          const observer = new MutationObserver(() => {
            if (!window.axe || !window.AccessLintCore) return;
            observer.disconnect();
            Math.random = () => ${axeFirst ? 0.25 : 0.75};
            const runAxe = axe.run;
            const runAudit = AccessLintCore.runAuditAsync;
            let runs = 0;
            axe.run = async (...args) => {
              console.log("audit:axe");
              runs++;
              const result = await runAxe(...args);
              Math.random = () => ${axeFirst ? 0.75 : 0.25};
              ${afterAxe}
              return result;
            };
            AccessLintCore.runAuditAsync = (...args) => {
              console.log("audit:accesslint");
              return runAudit(...args);
            };
            ${onReady}
          });
          observer.observe(document.head, { childList: true });
        </script></html>`,
    });
  });
  const result = await auditSite(context, "https://example.test", 1, 15000, evidence);
  return { result, calls };
}

test("runs axe on the main document and preserves frame and order diagnostics", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: `
      const frame = document.createElement("iframe");
      frame.srcdoc = "<h2></h2>";
      document.body.append(frame);
    `,
    afterAxe: `console.log("audit:" + JSON.stringify(args[1]));`,
  });
  assert.equal(result.axeStatus, "ok", result.axeError ?? undefined);
  assert.equal(result.frameCount, 1);
  assert.equal(result.axeFirst, true);
  assert.deepEqual(JSON.parse(calls[1]), {
    resultTypes: ["violations"],
    elementRef: true,
    iframes: false,
  });
  assert.equal(result.ruleCounts?.axe["empty-heading"], 1);
  assert.equal(result.ruleCounts?.axe["frame-title"], 1);
});

test("treats a stalled clock as a failed audit before computing ratios", async (t) => {
  const { result } = await auditChangingPage(t, {
    afterAxe: "performance.now = () => 0;",
  });
  assert.equal(result.axeStatus, "error");
  assert.equal(result.alStatus, "error");
  assert.equal(result.axeError, "invalid audit duration");
  assert.equal(result.alError, "invalid audit duration");
});

const redirectAfterInjection = `
  if (location.pathname === "/") setTimeout(() => location.assign("/ready"), 50);
`;

test("reinstalls both audits after a navigation during the initial wait", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: redirectAfterInjection,
    evidence: true,
  });
  assert.equal(result.status, "ok", result.error);
  assert.equal(result.evidence?.url, "https://example.test/ready");
  assert.equal(result.auditAttempts, 1);
  assert.deepEqual(calls, ["axe", "accesslint"]);
});

test("excludes an HTTP error after a navigation during the initial wait", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: redirectAfterInjection,
    redirectStatus: 503,
  });
  assert.equal(result.status, "error");
  assert.equal(result.error, "HTTP 503");
  assert.equal(result.auditAttempts, 0);
  assert.deepEqual(calls, []);
});

test("waits for a pending navigation whose response arrives after the quiet interval", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: redirectAfterInjection,
    evidence: true,
    redirectDelay: 1300,
  });
  assert.equal(result.status, "ok", result.error);
  assert.equal(result.evidence?.url, "https://example.test/ready");
  assert.equal(result.auditAttempts, 1);
  assert.deepEqual(calls, ["axe", "accesslint"]);
});

test("stops after one restart when the page keeps navigating", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: `setTimeout(() => location.assign("/ready"), 50);`,
  });
  assert.equal(result.status, "error");
  assert.match(result.error ?? "", /repeated navigation/);
  assert.equal(result.auditAttempts, 0);
  assert.deepEqual(calls, []);
});

test("discards an interrupted pair if the document navigates during an audit", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    afterAxe: `
      if (location.pathname === "/") {
        location.assign("/ready");
        await new Promise(resolve => setTimeout(resolve, 1500));
      }
    `,
    evidence: true,
  });
  assert.equal(result.status, "ok", result.error);
  assert.equal(result.evidence?.url, "https://example.test/ready");
  assert.equal(result.auditAttempts, 2);
  assert.deepEqual(calls, ["axe", "axe", "accesslint"]);
});

test("lets visibility attributes settle before either audit starts", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: `
      const heading = document.querySelector("h2");
      setTimeout(() => {
        heading.hidden = true;
        setTimeout(() => { heading.hidden = false; }, 600);
      }, 600);
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint"]);
  assert.equal(result.ruleCounts?.axe["empty-heading"], 1);
  assert.equal(result.ruleCounts?.accesslint["navigable/empty-heading"], 1);
});

test("waits for a quiet interval across same-size replacements before auditing", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    onReady: `
      document.querySelector("h2").textContent = "Loading";
      setTimeout(() => {
        const heading = document.querySelector("h2");
        heading.replaceWith(heading.cloneNode(true));
        setTimeout(() => { document.querySelector("h2").textContent = ""; }, 600);
      }, 600);
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint"]);
  assert.equal(result.ruleCounts?.axe["empty-heading"], 1);
  assert.equal(result.ruleCounts?.accesslint["navigable/empty-heading"], 1);
  assert.equal(result.auditAttempts, 1);
});

for (const axeFirst of [true, false]) {
  const order = axeFirst ? ["axe", "accesslint"] : ["accesslint", "axe"];
  test(`retries both audits in ${order.join(" then ")} order when targets are replaced`, async (t) => {
    const { result, calls } = await auditChangingPage(t, {
      axeFirst,
      evidence: true,
      afterAxe: `
        if (runs === 1) {
          const heading = document.querySelector("h2");
          heading.replaceWith(heading.cloneNode(true));
        }
      `,
    });
    assert.deepEqual(calls, [...order, ...order]);
    assert.equal(result.status, "ok", result.error);
    assert.equal(result.auditAttempts, 2);
    assert.equal(result.evidence?.axeFirst, axeFirst);
    const axe = result.evidence?.axeViolations.find((node) => node.ruleId === "empty-heading");
    const al = result.evidence?.alViolations.find(
      (node) => node.ruleId === "navigable/empty-heading",
    );
    assert.ok(axe?.elementId);
    assert.equal(axe.elementId, al?.elementId);
  });
}

test("retries a pair if the second audit finds a newly inserted target", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    afterAxe: `
      if (runs === 1) document.querySelector("main").append(document.createElement("h2"));
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint", "axe", "accesslint"]);
  assert.equal(result.ruleCounts?.axe["empty-heading"], 2);
  assert.equal(result.ruleCounts?.accesslint["navigable/empty-heading"], 2);
});

test("keeps stable findings despite unrelated DOM activity", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    afterAxe: `
      const probe = document.createElement("div");
      document.body.append(probe);
      probe.remove();
      document.body.append(document.createElement("span"));
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint"]);
  assert.equal(result.status, "ok", result.error);
  assert.equal(result.auditAttempts, 1);
});

test("counts unresolved findings separately from stale targets", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    afterAxe: `
      const heading = result.violations.find(rule => rule.id === "empty-heading");
      heading.nodes[0].element = null;
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint"]);
  assert.equal(result.status, "ok", result.error);
  assert.deepEqual(result.unresolvedNodes, { axe: 1, accesslint: 0 });
});

test("preserves an engine error when targets have also changed", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    axeFirst: false,
    afterAxe: `
      document.querySelector("h2").remove();
      throw new Error("engine failed");
    `,
  });
  assert.deepEqual(calls, ["accesslint", "axe"]);
  assert.equal(result.axeStatus, "error");
  assert.equal(result.axeError, "engine failed");
  assert.equal(result.auditAttempts, 1);
});

test("excludes a page with repeatedly replaced targets from comparisons and evidence", async (t) => {
  const { result, calls } = await auditChangingPage(t, {
    evidence: true,
    afterAxe: `
      const heading = document.querySelector("h2");
      heading.replaceWith(heading.cloneNode(true));
    `,
  });
  assert.deepEqual(calls, ["axe", "accesslint", "axe", "accesslint"]);
  assert.equal(result.status, "error");
  assert.match(result.error ?? "", /unstable DOM/i);
  assert.equal(result.auditAttempts, 2);
  assert.deepEqual(result.criteriaDetail, []);
  assert.equal(result.ruleCounts, undefined);
  assert.equal(result.evidence, undefined);
});

test("measures each async API through settlement, including the final blocked timer", async (t) => {
  const { result } = await auditChangingPage(t, {
    onReady: `
      AccessLintCore.runAudit = () => { throw new Error("unexpected sync call"); };
      AccessLintCore.runAuditAsync = async (root, options) => {
        if (root !== document || options.budgetMs !== 12 || !options.signal) throw new Error("audit options");
        await new Promise(resolve => setTimeout(resolve, 40));
        const end = performance.now() + 90;
        while (performance.now() < end) {}
        return { violations: [] };
      };
      axe.run = async () => {
        const end = performance.now() + 70;
        while (performance.now() < end) {}
        return { violations: [] };
      };
    `,
  });
  assert.equal(result.status, "ok", result.error);
  assert.deepEqual(result.asyncProtocol, { budgetMs: 12, probeIntervalMs: 4 });
  assert.ok(result.axeTiming, result.axeError ?? undefined);
  assert.ok(result.alTiming, result.alError ?? undefined);
  assert.equal(result.alTimeMs, result.alTiming.elapsedMs);
  assert.equal(result.axeTimeMs, result.axeTiming.elapsedMs);
  assert.ok(result.alTimeMs >= 125);
  assert.ok(result.alTiming.longestTaskMs >= 85);
  assert.ok(result.alTiming.blockingMs >= 35);
  assert.ok(result.alTiming.eventLoopDelayMs >= 80);
  assert.ok(result.axeTiming.longestTaskMs >= 65);
  assert.ok(result.axeTiming.blockingMs >= 15);
  assert.ok(result.axeTiming.eventLoopDelayMs >= 60);
});

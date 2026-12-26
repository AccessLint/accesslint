import assert from "node:assert/strict";
import { test } from "node:test";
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

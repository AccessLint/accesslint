import assert from "node:assert/strict";
import { summarizePerformance } from "../src/web-bench/performance.ts";

const criteria = {
  "4.1.2": "Name, Role, Value",
  "1.4.3": "Contrast (Minimum)",
  "2.4.4": "Link Purpose (In Context)",
  "1.1.1": "Non-text Content",
  "1.3.1": "Info and Relationships",
  "1.4.4": "Resize Text",
  "3.1.1": "Language of Page",
  "2.1.1": "Keyboard",
};

const sum = (values) => values.reduce((a, b) => a + b, 0);
const isCount = (value) => Number.isSafeInteger(value) && value >= 0;
const excludedExampleHosts =
  /adult|porn|xxx|casino|sex|gambl|poker|bet|slot|undress|charmbodies|boscuan|99play|playkaro|iceexchange|kanliao|xf777|cuddlepg|lovetrans|movierulz|77gg4|bk333|2jj393|[0-9]{10}/i;

function pairedResults(results, summary, sample) {
  assert.ok(!summary.evidenceEnabled, "Cannot publish evidence runs");
  const { versions } = summary;
  for (const version of [versions.bun, versions.axe, versions.playwright, versions.node]) {
    assert.match(version, /^\d+\.\d+\.\d+$/);
  }
  assert.match(versions.accesslint, /^\d+\.\d+\.\d+(?:-rc\.(?:0|[1-9]\d*))?$/);
  assert.match(versions.chromium, /^\d+\.\d+\.\d+\.\d+$/);
  assert.match(versions.ubuntu, /^\d{2}\.\d{2}$/);

  const ranks = new Map(sample.map(({ origin, rank }) => [origin, rank]));
  assert.equal(ranks.size, sample.length, "Duplicate sample origin");
  assert.equal(results.length, sample.length, "Incomplete sample");
  assert.equal(summary.totalSites, results.length, "Incorrect site count");
  for (const site of results) {
    assert.ok(!site.evidenceEnabled, "Cannot publish evidence shards");
    const { origin, rank, timestamp } = site;
    assert.match(origin, /^https?:\/\//);
    assert.equal(
      new URL(origin).origin,
      origin,
      "Expected an origin without a path or credentials",
    );
    assert.ok(
      Number.isSafeInteger(rank) && rank > 0 && ranks.get(origin) === rank,
      "Unexpected origin or rank",
    );
    ranks.delete(origin);
    assert.equal(new Date(timestamp).toISOString(), timestamp, "Invalid audit timestamp");
    assert.deepEqual(site.versions, versions, "Mismatched benchmark versions");
    for (const status of [site.status, site.axeStatus, site.alStatus]) {
      assert.ok(status === "ok" || status === "error", "Invalid audit status");
    }
  }
  const paired = results.filter(
    (r) => r.status === "ok" && r.axeStatus === "ok" && r.alStatus === "ok",
  );
  assert.ok(paired.length > 0, "No successful pairs");
  assert.equal(summary.okSites, paired.length, "Incorrect paired audit count");
  assert.equal(summary.errorSites, results.length - paired.length, "Incorrect failed audit count");
  return paired;
}

function checkedMedian(tool, paired, summary) {
  const times = paired.map((r) => r[tool + "TimeMs"]);
  const violations = paired.map((r) => r[tool + "ViolationCount"]);
  assert.ok(
    times.every((t) => Number.isFinite(t) && t >= 0 && t <= 12000),
    tool + " timing",
  );
  assert.ok(violations.every(isCount), tool + " violation count");
  assert.equal(summary[tool + "ViolationsTotal"], sum(violations), tool + " violation total");
  const mean = sum(times) / times.length;
  times.sort((a, b) => a - b);
  const mid = Math.floor(times.length / 2);
  const median = times.length % 2 ? times[mid] : (times[mid - 1] + times[mid]) / 2;
  assert.ok(Math.round(median) > 0, tool + " median must be positive");
  assert.deepEqual(
    summary[tool + "Stats"],
    {
      mean: Math.round(mean),
      median: Math.round(median),
      p95: Math.round(times[Math.ceil(0.95 * times.length) - 1]),
      min: Math.round(times[0]),
      max: Math.round(times.at(-1)),
    },
    tool + " timing statistics",
  );
  return median;
}

function validateDetail(site, detail, tool) {
  const found = site[tool + "WcagCriteria"].includes(detail.criterion);
  const ids = detail[tool + "RuleIds"];
  const count = detail[tool + "NodeCount"];
  assert.equal(detail[tool + "Found"], found, tool + " detection");
  assert.ok(Array.isArray(ids) && new Set(ids).size === ids.length, tool + " rule IDs");
  for (const id of ids) assert.match(id, /^[a-z0-9]+(?:[-/][a-z0-9]+)*$/, "Invalid rule ID");
  assert.equal(ids.length > 0, found, tool + " rules");
  assert.ok(
    isCount(count) && count >= ids.length && count <= site[tool + "ViolationCount"],
    tool + " node count",
  );
  assert.equal(count > 0, found, tool + " nodes");
}

function groupDetections(paired, concordance) {
  const groups = new Map();
  for (const row of concordance) {
    assert.match(row.criterion, /^\d+\.\d+\.\d+$/);
    assert.ok(!groups.has(row.criterion), "Duplicate concordance row");
    groups.set(row.criterion, { both: [], axeOnly: [], alOnly: [] });
  }
  for (const site of paired) {
    const detected = new Set([...site.axeWcagCriteria, ...site.alWcagCriteria]);
    assert.equal(site.criteriaDetail.length, detected.size, "Missing criterion detail");
    for (const detail of site.criteriaDetail) {
      const { criterion, axeFound, alFound } = detail;
      assert.ok(detected.delete(criterion) && groups.has(criterion), "Unexpected criterion");
      validateDetail(site, detail, "axe");
      validateDetail(site, detail, "al");
      const bucket = axeFound && alFound ? "both" : axeFound ? "axeOnly" : "alOnly";
      groups.get(criterion)[bucket].push({ origin: site.origin, rank: site.rank, detail });
    }
  }
  for (const row of concordance) {
    let neither = paired.length;
    for (const [key, sites] of Object.entries(groups.get(row.criterion))) {
      assert.equal(row[key], sites.length, row.criterion + " " + key);
      neither -= sites.length;
    }
    assert.equal(row.neither, neither, row.criterion + " neither");
    assert.equal(row.sampleSize, paired.length, row.criterion + " sample size");
  }
  return groups;
}

function topRules(sites, tool) {
  const counts = new Map();
  for (const { detail } of sites) {
    for (const id of detail[tool + "RuleIds"]) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([ruleId, count]) => ({ ruleId, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);
}

function selectExamples(sites) {
  if (sites.length <= 10) return sites;
  const groups = Map.groupBy(sites, ({ detail }) => detail.axeRuleIds[0] ?? detail.alRuleIds[0]);
  const selected = [];
  for (let i = 0; selected.length < 10; i++) {
    for (const group of groups.values()) {
      if (group[i]) selected.push(group[i]);
      if (selected.length === 10) break;
    }
  }
  return selected;
}

function examples(sites) {
  const candidates = sites.filter(
    ({ origin }) => !excludedExampleHosts.test(new URL(origin).hostname),
  );
  const items = selectExamples(candidates).map(({ origin, detail }) => {
    const { axeRuleIds, axeNodeCount, alRuleIds, alNodeCount } = detail;
    return { origin, axeRuleIds, axeNodeCount, alRuleIds, alNodeCount };
  });
  return { total: sites.length, items };
}

function criterionPage(criterion, name, buckets) {
  assert.ok(buckets, "Missing benchmark data for " + criterion);
  for (const sites of Object.values(buckets))
    sites.sort((a, b) => a.rank - b.rank || a.origin.localeCompare(b.origin, "en"));
  const allSites = Object.values(buckets).flat();
  const entries = Object.entries(buckets);
  return {
    criterion,
    name,
    concordance: Object.fromEntries(entries.map(([key, sites]) => [key, sites.length])),
    rules: { axe: topRules(allSites, "axe"), al: topRules(allSites, "al") },
    examples: Object.fromEntries(entries.map(([key, sites]) => [key, examples(sites)])),
  };
}

export function buildBenchData({ results, summary, sample, runId, commit }) {
  assert.match(commit, /^[0-9a-f]{40}$/);
  assert.match(String(runId), /^[1-9]\d*$/);
  const paired = pairedResults(results, summary, sample);
  const axeTime = checkedMedian("axe", paired, summary);
  const alTime = checkedMedian("al", paired, summary);
  const performance = summarizePerformance(results, paired);
  assert.deepEqual(summary.performance, performance, "Incorrect paired performance statistics");
  const groups = groupDetections(paired, summary.concordance);
  const pages = Object.entries(criteria).map(([id, name]) =>
    criterionPage(id, name, groups.get(id)),
  );
  const coverage = pages
    .map(({ criterion, name, concordance: { both, alOnly } }) => ({
      criterion,
      name,
      alDetects: both + alOnly,
      confirmedByAxe: both,
      alUnique: alOnly,
    }))
    .sort((a, b) => b.alDetects - a.alDetects);
  const total = sum(coverage.map((row) => row.alDetects));
  const confirmed = sum(coverage.map((row) => row.confirmedByAxe));
  assert.ok(total > 0, "No AccessLint detections");
  const { versions, totalSites, okSites, axeStats, alStats } = summary;
  const report = {
    totalSites,
    okSites,
    axeVersion: versions.axe,
    alVersion: versions.accesslint,
    playwrightVersion: versions.playwright,
    chromiumVersion: versions.chromium,
    ubuntuVersion: versions.ubuntu,
    nodeVersion: versions.node,
    bunVersion: versions.bun,
    commit,
    runId: String(runId),
    performance,
    axeMedian: axeStats.median,
    alMedian: alStats.median,
    axeP95: axeStats.p95,
    alP95: alStats.p95,
    axeSpeedup: Math.round((10 * axeTime) / alTime) / 10,
    confirmationPct: Math.round((100 * confirmed) / total),
    dateIso: results
      .map((r) => r.timestamp)
      .sort()
      .at(-1)
      .slice(0, 10),
    coverage,
    speedChart: {
      categories: ["axe-core", "@accesslint/core"],
      values: [axeStats.median, alStats.median],
      colors: ["#555555", "#0055cc"],
    },
    concordanceChart: {
      categories: coverage.map((c) => c.criterion + " " + c.name),
      axeConfirms: coverage.map((c) => c.confirmedByAxe),
      alUnique: coverage.map((c) => c.alUnique),
    },
  };
  return { summary: report, pages };
}

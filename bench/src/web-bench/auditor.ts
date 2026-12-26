import { AXE_PATH, AL_PATH } from "./bundles.js";
import type { BrowserContext, Page, Request } from "playwright";
import type { BrowserAuditResult, SiteAudit, CriterionPageResult } from "./types.js";
import { extractAxeWcagCriteria, deduplicateOverlapping } from "./wcag-mapping.js";

/**
 * Browser-side audit code injected via page.evaluate (as a string to
 * avoid tsx __name transforms).
 *
 * Randomizes axe/@accesslint/core execution order per page. Collects per-criterion
 * element sets and computes intersection/union counts in-browser.
 */
function buildAuditCode(timeout: number, captureEvidence: boolean, axeFirst: boolean): string {
  // Cap the in-page audit at 80% of the per-site timeout to leave room for navigation
  const auditTimeout = Math.round(timeout * 0.8);
  return `(async () => {
  var TIMEOUT = ${auditTimeout};
  var captureEvidence = ${captureEvidence};

  function withTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise(function(_, reject) {
        setTimeout(function() { reject(new Error("audit timeout")); }, ms);
      })
    ]);
  }

  function elapsedSince(start) {
    const elapsed = performance.now() - start;
    if (!Number.isFinite(elapsed) || elapsed <= 0) throw new Error("invalid audit duration");
    if (elapsed > TIMEOUT) throw new Error("audit timeout");
    return elapsed;
  }

  const initialElements = new Set(document.querySelectorAll('*'));

  var alRuleWcagMap = {};
  if (window.AccessLintCore && window.AccessLintCore.getActiveRules) {
    var rules = window.AccessLintCore.getActiveRules();
    for (var i = 0; i < rules.length; i++) {
      alRuleWcagMap[rules[i].id] = rules[i].wcag || [];
    }
  }

  // --- axe-core audit function ---
  function runAxe() {
    var axeTimeMs = 0;
    var axeViolationsRaw = [];
    var axeStatus = "ok";
    var axeError = null;
    var resultTypes = captureEvidence ? ["violations", "incomplete"] : ["violations"];
    return withTimeout(window.axe.run(document, { resultTypes, elementRef: true, iframes: false }), TIMEOUT)
      .then(function(axeResults) {
        axeTimeMs = elapsedSince(axeStart);
        axeViolationsRaw = axeResults.violations;
        return { axeTimeMs, axeViolationsRaw, incomplete: axeResults.incomplete, axeStatus: "ok", axeError: null };
      })
      .catch(function(e) {
        return { axeTimeMs: -1, axeViolationsRaw: [], axeStatus: "error", axeError: e instanceof Error ? e.message : String(e) };
      });
  }

  // --- @accesslint/core audit function ---
  function runAl() {
    var alTimeMs = 0;
    var alViolationsRaw = [];
    var alStatus = "ok";
    var alError = null;
    try {
      var alStart = performance.now();
      var alResultsRaw = window.AccessLintCore.runAudit(document);
      alTimeMs = elapsedSince(alStart);
      alViolationsRaw = alResultsRaw.violations;
      return { alTimeMs, alViolationsRaw, skippedRules: alResultsRaw.skippedRules, alStatus: "ok", alError: null };
    } catch (e) {
      return { alTimeMs: -1, alViolationsRaw: [], alStatus: "error", alError: e instanceof Error ? e.message : String(e) };
    }
  }

  // Randomize execution order
  var axeFirst = ${axeFirst};
  var axeStart, axeResult, alResult;

  if (axeFirst) {
    axeStart = performance.now();
    axeResult = await runAxe();
    alResult = runAl();
  } else {
    alResult = runAl();
    axeStart = performance.now();
    axeResult = await runAxe();
  }

  function targetChanged({ element }) {
    return element && (!element.isConnected ||
      (element.getRootNode() === document && !initialElements.has(element)));
  }

  if (axeResult.axeStatus === "ok" && alResult.alStatus === "ok" &&
      (axeResult.axeViolationsRaw.some(rule => rule.nodes.some(targetChanged)) ||
       alResult.alViolationsRaw.some(targetChanged))) {
    return { unstable: true };
  }

  // --- Process axe violations: keep element references for overlap ---
  var axeViolations = [];
  var axeElementsByCriterion = {};
  var unresolvedNodes = { axe: 0, accesslint: 0 };
  var wcagRegex = /^wcag(\\d)(\\d)(\\d+)$/;

  for (var ai = 0; ai < axeResult.axeViolationsRaw.length; ai++) {
    var av = axeResult.axeViolationsRaw[ai];
    axeViolations.push({ id: av.id, tags: av.tags, nodeCount: av.nodes.length, impact: av.impact });

    // Parse WCAG criteria from tags
    var axeCriteria = [];
    for (var ti = 0; ti < av.tags.length; ti++) {
      var m = av.tags[ti].match(wcagRegex);
      if (m) axeCriteria.push(m[1] + "." + m[2] + "." + m[3]);
    }

    // Resolve each node to a DOM element and group by criterion
    for (var ni = 0; ni < av.nodes.length; ni++) {
      var el = av.nodes[ni].element;
      if (!el) {
        unresolvedNodes.axe++;
        continue;
      }
      for (var ci = 0; ci < axeCriteria.length; ci++) {
        var crit = axeCriteria[ci];
        if (!axeElementsByCriterion[crit]) axeElementsByCriterion[crit] = new Set();
        axeElementsByCriterion[crit].add(el);
      }
    }
  }

  // --- Process @accesslint/core violations: keep element references for overlap ---
  var alViolMap = {};
  var alElementsByCriterion = {};

  for (var j = 0; j < alResult.alViolationsRaw.length; j++) {
    var viol = alResult.alViolationsRaw[j];
    if (!alViolMap[viol.ruleId]) {
      alViolMap[viol.ruleId] = { ruleId: viol.ruleId, count: 0, impact: viol.impact };
    }
    alViolMap[viol.ruleId].count++;

    // Resolve selector to DOM element and group by criterion
    var alEl = viol.element;
    if (!alEl) unresolvedNodes.accesslint++;
    var alCriteria = alRuleWcagMap[viol.ruleId] || [];
    for (var aci = 0; aci < alCriteria.length; aci++) {
      var ac = alCriteria[aci];
      if (!alElementsByCriterion[ac]) alElementsByCriterion[ac] = new Set();
      if (alEl) alElementsByCriterion[ac].add(alEl);
    }
  }
  var alViolations = Object.values(alViolMap);

  // --- Compute element-level overlap per criterion ---
  var elementOverlap = {};
  var allOverlapCriteria = {};
  for (var k in axeElementsByCriterion) allOverlapCriteria[k] = true;
  for (var k in alElementsByCriterion) allOverlapCriteria[k] = true;

  for (var oc in allOverlapCriteria) {
    var axeSet = axeElementsByCriterion[oc] || new Set();
    var alSet = alElementsByCriterion[oc] || new Set();
    if (axeSet.size === 0 && alSet.size === 0) continue;
    var intersection = 0;
    alSet.forEach(function(el) { if (axeSet.has(el)) intersection++; });
    elementOverlap[oc] = {
      axe: axeSet.size,
      al: alSet.size,
      intersection: intersection,
      union: axeSet.size + alSet.size - intersection
    };
  }

  function collectEvidence() {
    const ids = new Map();
    function identify(el) {
      if (!el) return { elementId: null, visible: null };
      if (!ids.has(el)) ids.set(el, {
        elementId: ids.size + 1,
        visible: Element.prototype.checkVisibility.call(el, { visibilityProperty: true, opacityProperty: true })
      });
      return ids.get(el);
    }
    function axeFindings(rules) {
      return rules.flatMap(rule => rule.nodes.map(node => ({
        ruleId: rule.id,
        ...identify(node.element),
        target: node.target,
        html: (node.html || "").slice(0, 500),
        message: node.failureSummary || rule.help,
        impact: node.impact || rule.impact
      })));
    }
    return {
      url: location.origin + location.pathname,
      axeFirst,
      axeViolations: axeFindings(axeResult.axeViolationsRaw),
      axeIncomplete: axeFindings(axeResult.incomplete || []),
      alViolations: alResult.alViolationsRaw.map(v => ({
        ruleId: v.ruleId,
        ...identify(v.element),
        target: [v.selector],
        html: v.html.slice(0, 500),
        message: v.message,
        context: v.context,
        impact: v.impact
      })),
      alSkippedRules: alResult.skippedRules || []
    };
  }

  return {
    unresolvedNodes,
    evidence: captureEvidence ? collectEvidence() : undefined,
    domElementCount: initialElements.size,
    axeFirst,
    frameCount: Array.from(initialElements).filter(el => el.localName === "iframe" || el.localName === "frame").length,
    axeTimeMs: axeResult.axeTimeMs,
    alTimeMs: alResult.alTimeMs,
    axeStatus: axeResult.axeStatus,
    alStatus: alResult.alStatus,
    axeError: axeResult.axeError,
    alError: alResult.alError,
    axeViolations: axeViolations,
    alViolations: alViolations,
    alRuleWcagMap: alRuleWcagMap,
    elementOverlap: elementOverlap
  };
})()`;
}

/** Map raw browser results to WCAG criteria and build per-criterion detail. */
function buildCriteriaDetail(raw: BrowserAuditResult): {
  axeWcag: string[];
  alWcag: string[];
  detail: CriterionPageResult[];
} {
  const axeWcagSet = new Set<string>();
  const axeCriteriaToRules = new Map<string, string[]>();
  const axeCriteriaNodeCount = new Map<string, number>();
  for (const v of raw.axeViolations) {
    const criteria = deduplicateOverlapping(extractAxeWcagCriteria(v.tags));
    for (const c of criteria) {
      axeWcagSet.add(c);
      const existing = axeCriteriaToRules.get(c) ?? [];
      existing.push(v.id);
      axeCriteriaToRules.set(c, existing);
      axeCriteriaNodeCount.set(c, (axeCriteriaNodeCount.get(c) ?? 0) + v.nodeCount);
    }
  }

  const alWcagSet = new Set<string>();
  const alCriteriaToRules = new Map<string, string[]>();
  const alCriteriaNodeCount = new Map<string, number>();
  for (const v of raw.alViolations) {
    const criteria = raw.alRuleWcagMap[v.ruleId] ?? [];
    for (const c of criteria) {
      alWcagSet.add(c);
      const existing = alCriteriaToRules.get(c) ?? [];
      existing.push(v.ruleId);
      alCriteriaToRules.set(c, existing);
      alCriteriaNodeCount.set(c, (alCriteriaNodeCount.get(c) ?? 0) + v.count);
    }
  }

  const allCriteria = new Set([...axeWcagSet, ...alWcagSet]);
  const detail: CriterionPageResult[] = [...allCriteria].sort().map((criterion) => {
    const overlap = raw.elementOverlap[criterion];
    return {
      criterion,
      axeFound: axeWcagSet.has(criterion),
      alFound: alWcagSet.has(criterion),
      axeRuleIds: axeCriteriaToRules.get(criterion) ?? [],
      alRuleIds: alCriteriaToRules.get(criterion) ?? [],
      axeNodeCount: axeCriteriaNodeCount.get(criterion) ?? 0,
      alNodeCount: alCriteriaNodeCount.get(criterion) ?? 0,
      axeElementCount: overlap?.axe ?? 0,
      alElementCount: overlap?.al ?? 0,
      elementIntersection: overlap?.intersection ?? 0,
      elementUnion: overlap?.union ?? 0,
    };
  });

  return {
    axeWcag: [...axeWcagSet].sort(),
    alWcag: [...alWcagSet].sort(),
    detail,
  };
}

async function waitForDom(page: Page) {
  // Wait for DOM to stabilize (SPA rendering) — up to 3s hard cap
  // Uses a string to avoid tsx __name transforms on arrow functions
  await page.evaluate(`new Promise(resolve => {
    let quiet;
    const observer = new MutationObserver(restart);
    const deadline = setTimeout(finish, 3000);
    function finish() {
      observer.disconnect();
      clearTimeout(quiet);
      clearTimeout(deadline);
      resolve();
    }
    function restart() {
      clearTimeout(quiet);
      quiet = setTimeout(finish, 1000);
    }
    observer.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
    restart();
  })`);
}

export async function auditStableDocument<T extends object>(
  page: Page,
  origin: string,
  runPair: (axeFirst: boolean, attempt: number) => Promise<T | { unstable: true }>,
  scripts: Array<{ path: string } | { content: string }> = [{ path: AXE_PATH }, { path: AL_PATH }],
): Promise<T> {
  let latest: Request | undefined;
  let ready: Request | undefined;
  const trackNavigation = (request: Request) => {
    if (request.isNavigationRequest() && request.frame() === page.mainFrame()) {
      latest = request;
    }
  };
  const markReady = () => {
    ready = latest;
  };
  page.on("request", trackNavigation);
  page.on("domcontentloaded", markReady);
  try {
    await page.goto(origin, { waitUntil: "domcontentloaded" });
    let axeFirst: boolean | undefined;
    let pairs = 0;
    for (let setup = 0; setup < 2; setup++) {
      if (latest !== ready) await page.waitForEvent("domcontentloaded");
      const navigation = ready;
      const response = await navigation?.response();
      if (!response) throw new Error("No navigation response");
      if (!response.ok()) throw new Error(`HTTP ${response.status()}`);
      try {
        for (const script of scripts) await page.addScriptTag(script);
        while (pairs < 2) {
          await waitForDom(page);
          if (navigation !== latest) break;
          axeFirst ??= await page.evaluate<boolean>("Math.random() < 0.5");
          pairs++;
          const result = await runPair(axeFirst, pairs);
          if (navigation !== latest) break;
          if (!("unstable" in result)) return result;
        }
      } catch (error) {
        if (navigation === latest) throw error;
      }
      if (pairs === 2) throw new Error("Unstable DOM: both audit attempts were interrupted");
    }
    throw new Error("Unstable DOM: repeated navigation during capture");
  } finally {
    page.off("request", trackNavigation);
    page.off("domcontentloaded", markReady);
  }
}

/** Audit a single site with axe-core and @accesslint/core. */
export async function auditSite(
  context: BrowserContext,
  origin: string,
  rank: number,
  timeout: number,
  captureEvidence = false,
): Promise<SiteAudit> {
  const page = await context.newPage();
  page.setDefaultTimeout(timeout);
  let auditAttempts = 0;

  // Hard deadline: if anything hangs beyond 2x the per-site timeout, force-close the page.
  const hardTimeout = timeout * 2;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      page.close({ runBeforeUnload: false }).catch(() => {});
      reject(new Error(`hard timeout after ${hardTimeout}ms`));
    }, hardTimeout);
  });

  try {
    const result = await Promise.race([
      deadline,
      (async (): Promise<SiteAudit> => {
        const raw = await auditStableDocument<BrowserAuditResult>(
          page,
          origin,
          (axeFirst, attempt) => {
            auditAttempts = attempt;
            return page.evaluate(buildAuditCode(timeout, captureEvidence, axeFirst));
          },
        );
        const { axeWcag, alWcag, detail } = buildCriteriaDetail(raw);

        const axeViolationCount = raw.axeViolations.reduce((sum, v) => sum + v.nodeCount, 0);
        const alViolationCount = raw.alViolations.reduce((sum, v) => sum + v.count, 0);

        return {
          origin,
          rank,
          status: "ok",
          auditAttempts,
          domElementCount: raw.domElementCount,
          frameCount: raw.frameCount,
          axeFirst: raw.axeFirst,
          axeTimeMs: raw.axeTimeMs,
          alTimeMs: raw.alTimeMs,
          axeStatus: raw.axeStatus,
          alStatus: raw.alStatus,
          axeError: raw.axeError,
          alError: raw.alError,
          axeViolationCount,
          alViolationCount,
          evidenceEnabled: captureEvidence,
          unresolvedNodes: raw.unresolvedNodes,
          ruleCounts: {
            axe: Object.fromEntries(raw.axeViolations.map((v) => [v.id, v.nodeCount])),
            accesslint: Object.fromEntries(raw.alViolations.map((v) => [v.ruleId, v.count])),
          },
          evidence: raw.evidence,
          axeWcagCriteria: axeWcag,
          alWcagCriteria: alWcag,
          criteriaDetail: detail,
          timestamp: new Date().toISOString(),
        };
      })(),
    ]);
    return result;
  } catch (err) {
    return {
      origin,
      rank,
      status: "error",
      auditAttempts,
      evidenceEnabled: captureEvidence,
      error: err instanceof Error ? err.message : String(err),
      domElementCount: 0,
      axeTimeMs: 0,
      alTimeMs: 0,
      axeStatus: "error",
      alStatus: "error",
      axeError: null,
      alError: null,
      axeViolationCount: 0,
      alViolationCount: 0,
      axeWcagCriteria: [],
      alWcagCriteria: [],
      criteriaDetail: [],
      timestamp: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timer);
    await Promise.race([page.close().catch(() => {}), new Promise((r) => setTimeout(r, 5000))]);
  }
}

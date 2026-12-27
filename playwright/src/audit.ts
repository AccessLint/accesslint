/**
 * Core audit logic — IIFE injection, page settle, audit execution, formatting.
 *
 * Works with both Page and Locator targets.
 *
 * This module is the `@accesslint/playwright/audit` entry point and is
 * deliberately free of import-time side effects: the root entry registers the
 * `toBeAccessible()` matcher with Playwright's `expect`, which makes it
 * unimportable from code driving raw `playwright` rather than
 * `@playwright/test`. Everything here works against either.
 */
import { createRequire } from "node:module";
import { AuditGuard } from "./audit-guard";
import type { Page, Locator, Frame } from "@playwright/test";
import {
  applyFailOnFilter,
  formatViolation as formatViolationShared,
  type BaseAccessibleMatcherOptions,
  type Impact,
} from "@accesslint/matchers-internal/audit";
import { version as coreVersion } from "@accesslint/core";
import type { TestEngine, TestEnvironment, Violation } from "@accesslint/core";

const require = createRequire(import.meta.url);
const iifePath = require.resolve("@accesslint/core/iife");

export type { Impact } from "@accesslint/matchers-internal/audit";

export interface AccessibleMatcherOptions extends BaseAccessibleMatcherOptions {
  asyncAudit?: boolean;
  /** Also audit iframe content. Defaults to true for Page targets. */
  includeFrames?: boolean;
  /** Also audit shadow DOM content. Defaults to true. */
  includeShadowDom?: boolean;
}

/**
 * Options subset that `@accesslint/core`'s `runAudit` accepts in-page. Needs
 * to be JSON-serializable because `page.evaluate` sends it across the boundary.
 */
export interface CoreAuditOptions {
  includeShadowDom?: boolean;
  disabledRules?: string[];
  includeAAA?: boolean;
  componentMode?: boolean;
  locale?: string;
}

export interface AuditViolation {
  ruleId: string;
  selector: string;
  html: string;
  impact: Impact;
  message: string;
}

export interface AuditResult {
  url: string;
  timestamp: number;
  testEngine: TestEngine;
  testEnvironment: TestEnvironment;
  violations: AuditViolation[];
  ruleCount: number;
  skippedRules: { ruleId: string; error: string }[];
}

/**
 * Raw result crossing the page boundary. Metadata fields are absent when the
 * page carries a pre-injected engine older than the metadata contract.
 */
type RawAuditResult = Omit<AuditResult, "testEngine" | "testEnvironment" | "skippedRules"> &
  Partial<Pick<AuditResult, "testEngine" | "testEnvironment" | "skippedRules">>;

function normalizeResult(raw: RawAuditResult): AuditResult {
  return {
    ...raw,
    testEngine: raw.testEngine ?? { name: "accesslint", version: coreVersion },
    testEnvironment: raw.testEnvironment ?? {
      userAgent: "",
      windowWidth: 0,
      windowHeight: 0,
      orientationAngle: 0,
      orientationType: "portrait-primary",
    },
    skippedRules: raw.skippedRules ?? [],
  };
}

interface BrowserAuditOptions {
  coreOpts: CoreAuditOptions;
  asyncAudit: boolean;
}

async function auditDocument(
  input: BrowserAuditOptions | Element,
  locatorOptions?: BrowserAuditOptions,
): Promise<RawAuditResult> {
  const root = input instanceof Element ? input : null;
  const { coreOpts, asyncAudit } = input instanceof Element ? locatorOptions! : input;
  const engine = (window as typeof window & { AccessLint: typeof import("@accesslint/core") })
    .AccessLint;
  if (asyncAudit && typeof engine.runAuditAsync !== "function") {
    throw new Error("asyncAudit requires an AccessLint engine with runAuditAsync");
  }
  const raw = asyncAudit
    ? await engine.runAuditAsync(document, coreOpts)
    : engine.runAudit(document, coreOpts);
  const violations = root
    ? raw.violations.filter((v) => {
        try {
          const violationEl = root.ownerDocument.querySelector(v.selector);
          return violationEl && root.contains(violationEl);
        } catch {
          return false;
        }
      })
    : raw.violations;
  return {
    url: raw.url,
    timestamp: raw.timestamp,
    testEngine: raw.testEngine,
    testEnvironment: raw.testEnvironment,
    ruleCount: raw.ruleCount,
    skippedRules: raw.skippedRules,
    violations: violations.map(({ ruleId, selector, html, impact, message }) => ({
      ruleId,
      selector,
      html,
      impact,
      message,
    })),
  };
}

function isPage(target: Page | Locator): target is Page {
  return typeof (target as Page).goto === "function";
}

function getPage(target: Page | Locator): Page {
  if (isPage(target)) return target;
  return target.page();
}

/**
 * Wait for the page to reach a stable state before auditing.
 *
 * 1. Waits for `domcontentloaded`
 * 2. Waits for a 100 ms window with no DOM mutations (max 2 s)
 */
export async function waitForPageSettle(target: Page | Locator): Promise<void> {
  const page = getPage(target);

  await page.waitForLoadState("domcontentloaded").catch(() => {});

  await page
    .evaluate(
      () =>
        new Promise<void>((resolve) => {
          const maxWait = setTimeout(() => {
            observer.disconnect();
            resolve();
          }, 2_000);

          let quietTimer = setTimeout(() => {
            clearTimeout(maxWait);
            observer.disconnect();
            resolve();
          }, 100);

          const observer = new MutationObserver(() => {
            clearTimeout(quietTimer);
            quietTimer = setTimeout(() => {
              clearTimeout(maxWait);
              observer.disconnect();
              resolve();
            }, 100);
          });

          observer.observe(document, {
            childList: true,
            subtree: true,
            attributes: true,
          });
        }),
    )
    .catch(() => {});
}

/**
 * Inject the `@accesslint/core` IIFE bundle as `window.AccessLint`, unless the
 * target already carries it.
 */
export async function ensureInjected(target: Page | Frame): Promise<void> {
  const hasAccessLint = await target.evaluate(
    () => typeof (window as any).AccessLint !== "undefined",
  );
  if (!hasAccessLint) {
    // Drop the tag once the bundle has executed: leaving it in the DOM
    // pollutes HTML snippets (and thus htmlFingerprint signals) captured
    // from ancestors like <html>, and only on runs that had to inject.
    const script = await target.addScriptTag({ path: iifePath });
    await script.evaluate((el) => (el as HTMLElement).remove());
  }
}

/**
 * Audit every shadow root reachable from `target`, one cold-cache rule sweep
 * per root. Callers composing their own traversal should time-box this: pages
 * built on a design system can carry hundreds of roots.
 *
 * Requires `ensureInjected(target)` first.
 */
export async function auditShadowDom(
  target: Page | Frame,
  coreOpts: CoreAuditOptions,
): Promise<AuditViolation[]> {
  return target.evaluate((opts) => {
    const { getActiveRules, clearAllCaches } = (window as any).AccessLint;

    function findShadowRoots(root: Node): ShadowRoot[] {
      const roots: ShadowRoot[] = [];
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
      let node: Node | null = walker.nextNode();
      while (node) {
        if ((node as Element).shadowRoot) {
          roots.push((node as Element).shadowRoot!);
          roots.push(...findShadowRoots((node as Element).shadowRoot!));
        }
        node = walker.nextNode();
      }
      return roots;
    }

    const shadowRoots = findShadowRoots(document);
    const violations: any[] = [];

    for (const shadowRoot of shadowRoots) {
      clearAllCaches();
      const rules = getActiveRules(opts);
      for (const rule of rules) {
        try {
          const ruleViolations = rule.run(shadowRoot);
          violations.push(...ruleViolations);
        } catch {
          // Skip rules that don't work on shadow roots (e.g., html-has-lang)
        }
      }
    }

    // Filter to violations actually inside a shadow root (selector contains >>>).
    // Document-level rules may leak through without throwing; their selectors
    // (e.g. "html") won't have the shadow boundary delimiter.
    return violations
      .filter((v: any) => v.selector.includes(">>>"))
      .map((v: any) => ({
        ruleId: v.ruleId,
        selector: v.selector,
        html: v.html,
        impact: v.impact,
        message: v.message,
      }));
  }, coreOpts);
}

async function getFrameSelectorPrefix(frame: Frame): Promise<string> {
  const parts: string[] = [];
  let current: Frame | null = frame;

  while (current && current.parentFrame()) {
    const parent: Frame = current.parentFrame()!;
    await ensureInjected(parent);
    const frameElementHandle = await current.frameElement();
    const selector = await parent.evaluate(
      (el) => (window as any).AccessLint.getSelector(el),
      frameElementHandle,
    );
    parts.unshift(selector + " >>>iframe>");
    current = parent;
  }

  return parts.join(" ");
}

export interface AuditFramesOptions {
  /** Also audit shadow roots inside each frame. Defaults to true. */
  includeShadowDom?: boolean;
  /**
   * Restrict to frames sharing the page's origin. Off by default (audit every
   * frame); callers who don't want third-party iframe cost or noise turn it on.
   */
  sameOriginOnly?: boolean;
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Audit each child frame and prefix its violation selectors with the
 * `>>>iframe>` path that locates the frame from the main document.
 *
 * Injects into each frame itself; no `ensureInjected` needed up front.
 */
export async function auditFrames(
  page: Page,
  includeShadowDom: boolean,
  coreOpts: CoreAuditOptions,
  options?: AuditFramesOptions,
): Promise<AuditViolation[]> {
  return collectFrameViolations(page, includeShadowDom, coreOpts, options);
}

async function collectFrameViolations(
  page: Page,
  includeShadowDom: boolean,
  coreOpts: CoreAuditOptions,
  options?: AuditFramesOptions,
  guard?: AuditGuard,
): Promise<AuditViolation[]> {
  const violations: AuditViolation[] = [];
  const frameOpts = { ...coreOpts, includeShadowDom };
  const mainFrame = page.mainFrame();
  const pageOrigin = options?.sameOriginOnly ? originOf(mainFrame.url()) : null;

  for (const frame of page.frames()) {
    if (frame === mainFrame) continue;
    if (frame.url() === "about:blank") continue;
    if (pageOrigin !== null && originOf(frame.url()) !== pageOrigin) continue;

    try {
      await ensureInjected(frame);
      const prefix = await getFrameSelectorPrefix(frame);

      await guard?.watch(frame, includeShadowDom);
      const { violations: frameViolations } = await frame.evaluate(auditDocument, {
        coreOpts: frameOpts,
        asyncAudit: !!guard,
      });

      for (const v of frameViolations) {
        v.selector = prefix + " " + v.selector;
        violations.push(v);
      }

      if (includeShadowDom) {
        const shadowViolations = await auditShadowDom(frame, frameOpts);
        for (const v of shadowViolations) {
          v.selector = prefix + " " + v.selector;
          violations.push(v);
        }
      }
    } catch (error) {
      if (guard && !frame.isDetached()) throw error;
      // Skip detached frames
    }
  }

  return violations;
}

export async function accesslintAudit(
  target: Page | Locator,
  options?: AccessibleMatcherOptions,
): Promise<AuditResult> {
  if (!options?.asyncAudit) return auditTarget(target, options);
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await waitForPageSettle(target);
    const guard = new AuditGuard();
    let result: AuditResult;
    let changed: boolean;
    try {
      result = await auditTarget(target, options, guard);
    } finally {
      changed = await guard.stop();
    }
    if (!changed) return result;
  }
  throw new Error(
    "The DOM changed during both async audit attempts. Wait for the page to settle before auditing.",
  );
}

async function auditTarget(
  target: Page | Locator,
  options?: AccessibleMatcherOptions,
  guard?: AuditGuard,
): Promise<AuditResult> {
  const page = getPage(target);
  await ensureInjected(page);
  await guard?.watch(page, options?.includeShadowDom !== false);

  const coreOpts: CoreAuditOptions = {
    includeShadowDom: options?.includeShadowDom,
    disabledRules: options?.disabledRules,
    includeAAA: options?.includeAAA,
    componentMode: options?.componentMode ?? !isPage(target),
    locale: options?.locale,
  };

  const input = { coreOpts, asyncAudit: !!guard };
  const raw = isPage(target)
    ? await page.evaluate(auditDocument, input)
    : await target.evaluate(auditDocument, input);
  const result = normalizeResult(raw);

  if (isPage(target)) {
    if (options?.includeShadowDom !== false) {
      const shadowViolations = await auditShadowDom(page, coreOpts);
      result.violations.push(...shadowViolations);
    }

    if (options?.includeFrames !== false) {
      const frameViolations = await collectFrameViolations(
        page,
        options?.includeShadowDom !== false,
        coreOpts,
        undefined,
        guard,
      );
      result.violations.push(...frameViolations);
    }
  }

  result.violations = applyFailOnFilter(result.violations, options?.failOn);

  return result;
}

/**
 * Format an audit violation into the shared failure-message block used across
 * @accesslint/jest, @accesslint/vitest, and @accesslint/playwright.
 *
 * Adapts the Playwright `AuditViolation` shape (which doesn't carry `element`
 * or structured `fix` fields — those are stripped when the audit result
 * crosses the page boundary) to the `Violation` shape that the shared
 * formatter expects.
 */
export function formatViolation(v: AuditViolation): string {
  return formatViolationShared(v as unknown as Violation);
}

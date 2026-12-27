# @accesslint/core

[![npm version](https://img.shields.io/npm/v/@accesslint/core)](https://www.npmjs.com/package/@accesslint/core)
[![license](https://img.shields.io/npm/l/@accesslint/core)](https://github.com/AccessLint/accesslint/blob/main/core/LICENSE)

`@accesslint/core` checks web pages and components for accessibility issues such as unnamed buttons, missing image descriptions, and hard-to-read text. Each finding tells you which element to inspect and what went wrong. Many also include a suggested fix.

The library includes 95 rules and has no runtime dependencies. Run a check in a single call during a test, or split it into batches to keep an interactive page responsive.

See the [package guide](https://github.com/AccessLint/accesslint#packages) for ready-made test matchers, command-line tools, and tools for coding assistants.

> Looking for CI? [AccessLint](https://www.accesslint.com?ref=readme_core) runs accessibility checks on every pull request and posts review comments directly on your GitHub PRs.

## Contents

- [When to use Core](#when-to-use-core)
- [Browser benchmarks](#browser-benchmarks)
- [Install](#install)
- [Quick start](#quick-start)
- [Observe changes after an action](#observe-changes-after-an-action)
- [API](#api)
- [Source mapping (React)](#attachreactfibersourceviolations-promisevoid)
- [Rules](#rules)
- [Compatibility](#compatibility)
- [Development](#development)

## When to use Core

- **Component tests.** Open a dialog, run [a synchronous audit](#check-a-component), and check the results before closing it. In React development builds, [source mapping](#attachreactfibersourceviolations-promisevoid) can also point you to the component file and line.
- **Browser tests and CI.** Use [Playwright](#inject-core-with-playwright) or [Cypress](#load-core-in-cypress) to check a page after signing in or submitting a form. A real browser can measure layout, colors, and scrolling that a simulated DOM may miss.
- **Browser extensions and live previews.** [Run checks in batches](#browser-extension) so the browser has time to handle clicks and keystrokes between batches.

Like [axe-core](https://github.com/dequelabs/axe-core), AccessLint checks the page’s DOM. Both `axe.run()` and Core’s `runAuditAsync()` can return a promise. Core also supports synchronous checks with `runAudit()` and manual scheduling with `createChunkedAudit()`.

## Browser benchmarks

In the [December 27 benchmark](https://www.accesslint.com/core/benches/), both tools completed audits on 3,571 of 5,000 pages. AccessLint finished sooner on 3,541 of those pages. Comparing times page by page, axe-core took a median of **5.46 times as long** as AccessLint.

| Measure                    | AccessLint 1.0.0 | axe-core 4.14.1 |
| -------------------------- | ---------------: | --------------: |
| Median audit time          |            53 ms |          333 ms |
| 95th percentile audit time |           468 ms |        1,554 ms |
| Audits with long tasks     |            4.59% |          91.91% |
| Median total blocking time |             0 ms |        232.9 ms |
| Browser bundle             |        172.88 kB |       653.78 kB |
| Browser bundle with gzip   |         52.52 kB |       182.61 kB |

The benchmark timed `runAuditAsync()` and `axe.run()` on the same document with each tool’s default rules. Times include pauses between batches and exclude page loads and script injection.

A long task keeps the browser’s main thread busy for at least 50 ms, which can delay clicks and keystrokes. Other scripts on the page can also contribute to long tasks.

## Install

```sh
npm install @accesslint/core
```

Core ships as ES modules, CommonJS, and a standalone browser script (`@accesslint/core/iife`). In Node.js, supply a document from a DOM environment such as happy-dom or jsdom.

## Quick start

### Check a page

Run this in your browser app after the page has rendered.

```js
import { runAudit } from "@accesslint/core";

const { violations, skippedRules } = runAudit(document);

for (const { selector, message, fix } of violations) {
  console.log(selector, message, fix);
}
if (skippedRules.length) console.warn(skippedRules);
```

For example, `<button id="save"></button>` produces a finding for `#save` with the message “Button has no discernible text.” Adding visible text, as in `<button id="save">Save</button>`, gives the button a name. Check `skippedRules` too. It lists any rules that couldn’t finish because of an error.

### Check a component

Pass the rendered element as `root` to check a component alongside the rest of the page. Set `componentMode: true` to skip page-level checks such as the document title. This example uses Vitest and React Testing Library in a DOM environment.

```tsx
import { expect, test } from "vitest";
import { render } from "@testing-library/react";
import { runAudit } from "@accesslint/core";

test("the open settings dialog has no accessibility violations", () => {
  const { getByRole } = render(
    <dialog open aria-labelledby="settings">
      <h2 id="settings">Settings</h2>
      <button>Close</button>
    </dialog>,
  );

  const dialog = getByRole("dialog");
  const { violations, skippedRules } = runAudit(dialog.ownerDocument, {
    root: dialog,
    componentMode: true,
  });
  expect(skippedRules).toEqual([]);
  expect(violations).toEqual([]);
});
```

Try removing `aria-labelledby="settings"`. Core reports the unnamed dialog because the root itself is in scope. An unnamed button elsewhere on the page won’t appear in the results.

### Browser extension

In a bundled content script, schedule one batch per animation frame. The browser can handle input and paint the page before the next batch.

```js
import { createChunkedAudit } from "@accesslint/core";

const audit = createChunkedAudit(document);
let shown = 0;

function checkNextBatch() {
  const hasMore = audit.processChunk(8);
  const findings = audit.getViolations();
  if (findings.length > shown) {
    console.table(findings.slice(shown));
    shown = findings.length;
  }
  if (hasMore) {
    requestAnimationFrame(checkNextBatch);
    return;
  }
  console.table(audit.getSkippedRules());
}

requestAnimationFrame(checkNextBatch);
```

Each call to `getViolations()` returns all findings from completed rules so far. The example shows only new findings after each batch, including the last one. To limit these updates to a component, pass `{ root: dialog }` as the second argument to `createChunkedAudit()` with the [dialog element](#check-a-component).

The 8 ms budget is a target. Core checks the clock between rules and during longer scans. A single expensive step can take longer. If the page changes substantially during the audit, start a new audit to check the new state.

### Observe changes after an action

Use `@accesslint/core/observe` to find out what changed when a user opened a menu, submitted a form, or moved focus. The observer runs only when you call it. The standard Core entry points stay the same size.

```js
import { createObserver } from "@accesslint/core/observe";

const observer = createObserver(document, {
  onReport(report) {
    if (report.settled) console.log(report.id, report.audit, report.changes);
  },
});

try {
  await observer.observe("before");
  document.querySelector("#options").click();
  const focus = observer.preview();
  const result = await observer.observe("open");
  if (!result.settled) console.log("Still changing", focus);
} finally {
  observer.close();
}
```

Use a string or finite number to identify each action. Await one observation before starting another. `preview()` reads the current focus without running rules. `observe(id)` waits for a quiet period (50 ms by default) before a synchronous audit. If the page keeps changing for `timeoutMs` (default 900 ms), you get `settled: false` and `audit.pending: true`. The timeout applies to settling. A pending result skips the scan and preserves the last settled comparison point.

The first settled report lists `audit.existing`. Later reports identify the previous observation in `comparedTo` and group `audit.added` and `audit.cleared` by rule, matching findings by rule ID and selector. A skipped check cannot clear a finding. A finding after a skipped check can have an unknown origin (`audit.unknown`). Replacing the document starts a new baseline.

Reports include up to three example targets per group, six control changes and a count of additional changes. Control changes cover the main document, including expanded, checked, invalid, dialog and live region states. Focus sampling follows open shadow roots. Visibility and outline contrast are estimates that need review. A focus change alone doesn't establish a violation.

If you already have a completed audit, use `await observer.record(id, { violations, skippedRules })`. With the [chunked audit above](#browser-extension), supply `audit.getViolations()` and `audit.getSkippedRules()` after the last batch. This samples the current page immediately, marks the source as `provided` and reports zero scan time. The caller decides when the page is ready.

Options include `quietMs`, `timeoutMs`, `preferTestIds` for unique test IDs, `audit` for rule settings and `includeSnapshot` for all captured control states and finding selectors. Times in `ms.observe` and `ms.scan` describe the observation and its audit respectively. Reports can contain page text, accessible names, selectors and URL paths. Review them before forwarding or storing them.

For browser automation, see [Playwright observations](https://github.com/AccessLint/accesslint/blob/main/playwright/README.md#observe-interactions). The self-contained browser build at `@accesslint/core/observe/iife` exposes `AccessLintObserver.createObserver`.

### Inject Core with Playwright

Load the standalone Core script into the page, then return the findings to the test runner.

```ts
// a11y.spec.ts
import { test, expect } from "@playwright/test";

const iife = require.resolve("@accesslint/core/iife");

test("page has no accessibility violations", async ({ page }) => {
  await page.goto("https://example.com");

  await page.addScriptTag({ path: iife });

  const violations = await page.evaluate(() => {
    const { runAudit } = (window as any).AccessLint;
    return runAudit(document).violations.map((v: any) => ({
      ruleId: v.ruleId,
      message: v.message,
      selector: v.selector,
      impact: v.impact,
    }));
  });

  expect(violations).toEqual([]);
});
```

### Load Core in Cypress

Create a reusable command that runs Core in the same window as the page under test.

```js
// cypress/e2e/a11y.cy.js
Cypress.Commands.add("audit", () => {
  return cy.readFile("node_modules/@accesslint/core/dist/index.iife.js").then((src) => {
    return cy.window().then((win) => {
      win.eval(src);
      const result = win.AccessLint.runAudit(win.document);
      return result.violations;
    });
  });
});

describe("sample.html accessibility audit", () => {
  beforeEach(() => {
    cy.visit("sample.html");
  });

  it("has no accessibility violations", () => {
    cy.audit().should("have.length", 0);
  });
});
```

## API

### `runAudit(doc: Document, options?: AuditOptions): AuditResult`

Run all active rules against a document in one synchronous call. Options apply only to that audit.

Link name and contrast checks include open shadow roots by default. Pass `{ includeShadowDom: false }` to skip targets inside those roots. Text assigned to slots can still be checked.

```ts
interface AuditOptions {
  root?: Element;
  includeShadowDom?: boolean;
  additionalRules?: Rule[];
  disabledRules?: string[];
  includeAAA?: boolean;
  componentMode?: boolean;
  locale?: string;
}
```

**Choose what to check.** [Pass a root element](#check-a-component) to `runAudit`, `runAuditAsync`, or `createChunkedAudit`. It must belong to the document you pass to the audit. Omit `root` to check the whole document.

- `root` limits findings to the element itself and its DOM descendants. A dialog rendered through a portal outside the root needs its own audit. Findings without a resolved target are omitted.
- `componentMode` skips built-in page-level rules. You can use it independently of `root`.

Element checks can still follow `aria-labelledby` to a heading outside the root and read styles inherited from ancestors. Some rules, such as duplicate ID checks, still inspect the whole document, so page size can affect audit time.

```ts
interface AuditResult {
  url: string;
  timestamp: number;
  testEngine: TestEngine;
  testEnvironment: TestEnvironment;
  violations: Violation[];
  ruleCount: number;
  skippedRules: { ruleId: string; error: string }[];
}

interface TestEngine {
  name: "accesslint";
  version: string;
}

interface TestEnvironment {
  userAgent: string;
  windowWidth: number;
  windowHeight: number;
  orientationAngle: number;
  orientationType: string;
}
```

`testEngine.version` is the `@accesslint/core` engine version. `testEnvironment` describes the audited document's realm; unreadable values fall back to `""`, `0`, and `"portrait-primary"`.

```ts
interface Violation {
  ruleId: string;
  selector: string;
  html: string;
  impact: "critical" | "serious" | "moderate" | "minor";
  message: string;
  context?: string;
  fix?: FixSuggestion;
  element?: Element;
  /** Source-code locations for the violating element, when populated by `attachReactFiberSource`. */
  source?: SourceLocation[];
}

interface SourceLocation {
  file: string;
  line: number;
  column?: number;
  /** Component or function name, when known (e.g. "ProductCard"). */
  symbol?: string;
  /** 0 = JSX literal that produced the element; 1+ = enclosing component(s). */
  ownerDepth: number;
}
```

### `runAuditAsync(doc: Document, options?: AsyncAuditOptions): Promise<AuditResult>`

Use this on a live page to let the browser handle input and rendering during a long audit. It starts immediately and returns the same result shape as `runAudit`. The rules run in order on the main thread. Small audits can finish in one task.

```ts
import { runAuditAsync } from "@accesslint/core";

const controller = new AbortController();
const result = await runAuditAsync(document, {
  budgetMs: 6,
  signal: controller.signal,
});
```

All `AuditOptions` apply. The optional `budgetMs` defaults to 12 and must be finite and positive. Try 6 ms for interactive previews to give the browser more opportunities to handle input. Shorter budgets can increase total audit time, especially when the browser falls back to timers.

Automatic and manual chunking check the budget between rules and during longer scans, including contrast, nested controls and ARIA attributes. The checks for invalid ARIA attribute names, invalid values and prohibited attributes share one scan. A single expensive target, a rule that runs to completion or result processing can still exceed the budget.

Keep the DOM and styles stable while the audit runs. Call `controller.abort()` when the page changes and start a fresh audit after it settles. Cancellation is cooperative. The promise rejects with the signal's reason at the next cancellation check.

### `version: string`

The engine version, mirroring `axe.version`. Also available as `AccessLint.version` on the standalone (IIFE) global.

```ts
import { version } from "@accesslint/core";
```

### `createChunkedAudit(doc: Document, options?: AuditOptions): ChunkedAudit`

Call `processChunk(budgetMs)` until it returns `false`. Use `getViolations()` and `getSkippedRules()` to read results so far. The [browser extension example](#browser-extension) uses the default rules. This version also checks enhanced contrast.

Each audit reuses its own DOM and style calculations across chunks. Keep the document stable while an audit runs. If the content changes, stop scheduling that audit and start a new one.

```js
const audit = createChunkedAudit(document, { includeAAA: true });

function processNext() {
  const hasMore = audit.processChunk(16); // 16ms budget per frame
  if (hasMore) requestAnimationFrame(processNext);
  else console.log(audit.getViolations());
}

processNext();
```

### `rules`

Array of all bundled `Rule` objects.

### `getActiveRules(options?: AuditOptions): Rule[]`

Returns bundled rules filtered by the given options: excludes AAA-level rules unless `includeAAA` is set, excludes page-level rules when `componentMode` is true, excludes ids in `disabledRules`, and appends `additionalRules`. When `locale` is passed, returns shallow-cloned rules with translated descriptions and guidance.

### `getRuleById(id, options?: { locale?: string; additionalRules?: Rule[] }): Rule | undefined`

Look up a rule by its ID. Pass `locale` to get the translated rule, or `additionalRules` to also search custom rules.

### `attachReactFiberSource(violations): Promise<void>`

Opt-in, in-page post-processor that attaches `source` locations to each
violation by walking React fibers. No-op on non-React pages, production builds,
or when no fiber is found; never throws. Requires the JSX `__source` transform
and dev sourcemaps (default in CRA, Next dev, Vite + React).

When the fiber carries `_debugSource` (Vite, CRA) it is trusted as-is;
otherwise `_debugStack` (e.g. Next.js dev) is parsed and resolved through the
chunk's `.js.map`.

> **Limitation:** on the `_debugSource` path, dev servers that inject a
> per-module preamble (notably Vite, both React 18 and 19) offset the reported
> line/column — the file and component stay correct, but the line can point
> further down than the true source. The `_debugStack` path is unaffected.

```ts
// In a Playwright test, after the audit:
const violations = await page.evaluate(async () => {
  const { runAudit, attachReactFiberSource } = (window as any).AccessLint;
  const result = runAudit(document);
  await attachReactFiberSource(result.violations);
  return result.violations;
});

console.log(violations[0].source);
// [{ file: "src/components/ProductCard.tsx", line: 42, column: 7, symbol: "ProductCard", ownerDepth: 0 }, ...]
```

### Utilities

Helpers for building custom rules:

- `getAccessibleName(el)` — compute the accessible name of an element
- `getComputedRole(el)` — get the computed ARIA role
- `getImplicitRole(el)` — get the implicit (native) ARIA role
- `isAriaHidden(el)` — check if an element is hidden via `aria-hidden`
- `isValidRole(role)` — check if a string is a valid ARIA role
- `getAccessibleTextContent(el)` — get text content respecting `aria-hidden`
- `getSelector(el)` — generate a CSS selector for an element
- `getHtmlSnippet(el)` — get a truncated HTML snippet of an element

## Rules

By default, Core runs 94 checks for WCAG 2.2 Level A and AA criteria and accessibility best practices. Enable the 95th rule, enhanced contrast at Level AAA, with `runAudit(document, { includeAAA: true })`. Automated checks cover only part of accessibility testing. For example, a check can detect a missing image description, but a person still needs to judge whether it conveys the image’s purpose.

Rule IDs match the `ruleId` field in violations and are used with the `disabledRules` option and `getRuleById()`.

<details>
<summary>View all rules</summary>

| Rule                                         | Level | WCAG         | Description                                                      |
| -------------------------------------------- | ----- | ------------ | ---------------------------------------------------------------- |
| `navigable/document-title`                   | A     | 2.4.2        | Documents must have a `<title>` element.                         |
| `navigable/bypass`                           | A     | —            | Page must have a mechanism to bypass repeated blocks.            |
| `navigable/page-has-heading-one`             | A     | —            | Page should contain a level-one heading.                         |
| `labels-and-names/frame-title`               | A     | 4.1.2        | Frames must have an accessible name.                             |
| `labels-and-names/frame-title-unique`        | A     | 4.1.2        | Frame titles should be unique.                                   |
| `distinguishable/meta-viewport`              | AA    | 1.4.4        | Viewport meta must not disable user scaling.                     |
| `enough-time/meta-refresh`                   | A     | 2.2.1        | Meta refresh must not redirect or refresh automatically.         |
| `enough-time/meta-refresh-no-exception`      | A     | 2.2.1        | Meta refresh must not be used with a delay (no exceptions).      |
| `enough-time/blink`                          | A     | 2.2.2        | `<blink>` must not be used.                                      |
| `enough-time/marquee`                        | A     | 2.2.2        | `<marquee>` must not be used.                                    |
| `text-alternatives/img-alt`                  | A     | 1.1.1        | Images must have alternate text.                                 |
| `text-alternatives/svg-img-alt`              | A     | 1.1.1        | SVG images must have an accessible name.                         |
| `text-alternatives/input-image-alt`          | A     | 1.1.1, 4.1.2 | Image inputs must have alternate text.                           |
| `text-alternatives/image-redundant-alt`      | A     | —            | Image alt should not duplicate adjacent text.                    |
| `text-alternatives/image-alt-words`          | A     | —            | Alt text should not contain "image", "photo", etc.               |
| `text-alternatives/area-alt`                 | A     | 1.1.1, 4.1.2 | `<area>` elements must have alt text.                            |
| `text-alternatives/object-alt`               | A     | 1.1.1        | `<object>` elements must have alt text.                          |
| `text-alternatives/role-img-alt`             | A     | 1.1.1        | `role="img"` elements must have an accessible name.              |
| `keyboard-accessible/server-image-map`       | A     | 2.1.1        | Server-side image maps must not be used.                         |
| `labels-and-names/form-label`                | A     | 4.1.2        | Form elements must have labels.                                  |
| `labels-and-names/multiple-labels`           | A     | —            | Form fields should not have multiple labels.                     |
| `labels-and-names/input-button-name`         | A     | 4.1.2        | Input buttons must have discernible text.                        |
| `adaptable/autocomplete-valid`               | AA    | 1.3.5        | Autocomplete attribute must use valid values.                    |
| `labels-and-names/label-content-mismatch`    | A     | —            | Accessible name must contain visible text.                       |
| `labels-and-names/label-title-only`          | A     | —            | Forms should not use title as the only label.                    |
| `keyboard-accessible/tabindex`               | A     | —            | tabindex should not be greater than 0.                           |
| `keyboard-accessible/focus-order`            | A     | —            | Focusable elements must have an appropriate role.                |
| `keyboard-accessible/nested-interactive`     | A     | 4.1.2        | Interactive controls must not be nested.                         |
| `keyboard-accessible/scrollable-region`      | A     | 2.1.1        | Scrollable regions must be keyboard accessible.                  |
| `keyboard-accessible/accesskeys`             | A     | —            | Accesskey values must be unique.                                 |
| `keyboard-accessible/focus-visible`          | AA    | 2.4.7        | Elements in focus order must have a visible focus indicator.     |
| `navigable/heading-order`                    | A     | —            | Heading levels should increase by one.                           |
| `navigable/empty-heading`                    | A     | —            | Headings must have discernible text.                             |
| `navigable/p-as-heading`                     | A     | —            | Paragraphs should not be styled as headings.                     |
| `landmarks/landmark-main`                    | A     | —            | Page should have one main landmark.                              |
| `landmarks/no-duplicate-banner`              | A     | —            | No duplicate banner landmarks.                                   |
| `landmarks/no-duplicate-contentinfo`         | A     | —            | No duplicate contentinfo landmarks.                              |
| `landmarks/no-duplicate-main`                | A     | —            | No duplicate main landmarks.                                     |
| `landmarks/banner-is-top-level`              | A     | —            | Banner landmark should be top-level.                             |
| `landmarks/contentinfo-is-top-level`         | A     | —            | Contentinfo landmark should be top-level.                        |
| `landmarks/main-is-top-level`                | A     | —            | Main landmark should be top-level.                               |
| `landmarks/complementary-is-top-level`       | A     | —            | Aside landmark should be top-level.                              |
| `landmarks/landmark-unique`                  | A     | —            | Landmarks of the same type should have unique labels.            |
| `landmarks/region`                           | A     | —            | All content should be within landmarks.                          |
| `adaptable/list-children`                    | A     | 1.3.1        | `<ul>` and `<ol>` must only contain valid children.              |
| `adaptable/listitem-parent`                  | A     | 1.3.1        | `<li>` must be in a `<ul>`, `<ol>`, or `<menu>`.                 |
| `adaptable/dl-children`                      | A     | 1.3.1        | `<dt>` and `<dd>` must be in a `<dl>`.                           |
| `adaptable/definition-list`                  | A     | 1.3.1        | `<dl>` must only contain valid children.                         |
| `distinguishable/letter-spacing`             | AA    | 1.4.12       | Letter spacing with `!important` must be at least 0.12em.        |
| `distinguishable/line-height`                | AA    | 1.4.12       | Line height with `!important` must be at least 1.5.              |
| `distinguishable/word-spacing`               | AA    | 1.4.12       | Word spacing with `!important` must be at least 0.16em.          |
| `adaptable/orientation-lock`                 | AA    | 1.3.4        | Page orientation must not be restricted.                         |
| `aria/aria-roles`                            | A     | 4.1.2        | ARIA role values must be valid.                                  |
| `aria/aria-valid-attr`                       | A     | 4.1.2        | ARIA attributes must be valid (correctly spelled).               |
| `aria/aria-valid-attr-value`                 | A     | 4.1.2        | ARIA attributes must have valid values.                          |
| `aria/aria-required-attr`                    | A     | 4.1.2        | Required ARIA attributes must be present.                        |
| `aria/aria-allowed-attr`                     | A     | 4.1.2        | ARIA attributes must be allowed for the role.                    |
| `aria/aria-allowed-role`                     | A     | 4.1.2        | ARIA role must be appropriate for the element.                   |
| `adaptable/aria-required-children`           | A     | 1.3.1        | ARIA roles must have required child roles.                       |
| `adaptable/aria-required-parent`             | A     | 1.3.1        | ARIA roles must be in required parent roles.                     |
| `aria/aria-hidden-body`                      | A     | 4.1.2        | `aria-hidden` must not be on `<body>`.                           |
| `aria/aria-hidden-focus`                     | A     | 4.1.2        | `aria-hidden` regions must not contain focusable elements.       |
| `labels-and-names/aria-command-name`         | A     | 4.1.2        | ARIA commands must have an accessible name.                      |
| `labels-and-names/aria-input-field-name`     | A     | 4.1.2        | ARIA input fields must have an accessible name.                  |
| `labels-and-names/aria-toggle-field-name`    | A     | 4.1.2        | ARIA toggle fields must have an accessible name.                 |
| `labels-and-names/aria-meter-name`           | A     | 4.1.2        | ARIA meters must have an accessible name.                        |
| `labels-and-names/aria-progressbar-name`     | A     | 4.1.2        | ARIA progressbars must have an accessible name.                  |
| `labels-and-names/aria-dialog-name`          | A     | 4.1.2        | ARIA dialogs must have an accessible name.                       |
| `labels-and-names/aria-tooltip-name`         | A     | 4.1.2        | ARIA tooltips must have an accessible name.                      |
| `labels-and-names/aria-treeitem-name`        | A     | 4.1.2        | ARIA treeitems must have an accessible name.                     |
| `aria/aria-prohibited-attr`                  | A     | 4.1.2        | ARIA attributes must not be prohibited for the role.             |
| `aria/presentation-role-conflict`            | A     | 4.1.2        | Presentation role must not conflict with focusability.           |
| `aria/presentational-children-focusable`     | A     | 4.1.2        | Presentational children must not contain focusable content.      |
| `labels-and-names/button-name`               | A     | 4.1.2        | Buttons must have discernible text.                              |
| `labels-and-names/summary-name`              | A     | 4.1.2        | `<summary>` elements must have an accessible name.               |
| `navigable/link-name`                        | A     | 2.4.4, 4.1.2 | Links must have discernible text.                                |
| `navigable/skip-link`                        | A     | 2.4.1        | Skip links must point to a valid target.                         |
| `distinguishable/link-in-text-block`         | A     | 1.4.1        | Links in text blocks must be distinguishable by more than color. |
| `readable/html-has-lang`                     | A     | 3.1.1        | `<html>` must have a `lang` attribute.                           |
| `readable/html-lang-valid`                   | A     | 3.1.1        | `lang` on `<html>` must be valid.                                |
| `readable/valid-lang`                        | AA    | 3.1.2        | `lang` attribute must have a valid value on all elements.        |
| `readable/html-xml-lang-mismatch`            | A     | 3.1.1        | `lang` and `xml:lang` must match.                                |
| `adaptable/td-headers-attr`                  | A     | 1.3.1        | Table headers references must be valid.                          |
| `adaptable/th-has-data-cells`                | A     | 1.3.1        | Table headers should be associated with data cells.              |
| `adaptable/td-has-header`                    | A     | 1.3.1        | Data cells in large tables should have associated headers.       |
| `adaptable/scope-attr-valid`                 | A     | 1.3.1        | `scope` attribute must have a valid value.                       |
| `adaptable/empty-table-header`               | A     | —            | Table headers should have visible text.                          |
| `labels-and-names/duplicate-id-aria`         | A     | 4.1.2        | IDs used in ARIA must be unique.                                 |
| `time-based-media/video-captions`            | A     | 1.2.2        | Videos must have captions.                                       |
| `time-based-media/audio-transcript`          | A     | 1.2.1        | Audio elements should have a text alternative.                   |
| `distinguishable/color-contrast`             | AA    | 1.4.3        | Text must have sufficient color contrast.                        |
| `input-assistance/accessible-authentication` | AA    | 3.3.8        | Password inputs must not block password managers.                |
| `distinguishable/color-contrast-enhanced`    | AAA   | 1.4.6        | Text must have enhanced color contrast (AAA).                    |

</details>

## Compatibility

Tested in the following environments:

| Environment   | Support |
| ------------- | ------- |
| Node.js 18+   | Yes     |
| happy-dom     | Yes     |
| jsdom         | Yes     |
| Chrome / Edge | Yes     |
| Firefox       | Yes     |
| Safari        | Yes     |

## Development

```sh
npm install
npm test        # 1191 tests
npm run bench   # performance benchmarks
npm run build   # produces dist/index.js, dist/index.cjs, dist/index.d.ts, dist/index.iife.js
```

To capture a local HTML fixture in an installed copy of Firefox, run `node scripts/firefox-screenshot.mjs fixture.html result.png` from `core/`. Choose a new output filename. The command uses a temporary profile and launches Firefox through LaunchServices on macOS to avoid a [headless startup hang](https://bugzilla.mozilla.org/show_bug.cgi?id=2060476).

### ACT conformance

Run `bunx turbo run act --filter=@accesslint/core` from the repository root with Playwright Chromium installed. Turbo builds the browser bundle, prepares the approved W3C examples, runs the browser tests and checks the EARL report. Use `--force` to bypass cached tasks. From `core/`, `bun run act:check` validates existing results. A direct `npx playwright test` run can focus on individual cases without replacing the report.

The gate checks the generated fixtures against the index and source documents. Each combination of ACT requirement, source URL and core rule must have exactly one assertion from the final Playwright attempt. The report and its checksum in `act-fixtures/` must match the fixture manifest, browser bundle and test code. For ACT requirements with multiple contributing rules, the results still reflect their combined findings.

Each represented core rule needs at least one evaluated example and 80% agreement. A correct finding on an example expected to fail counts as agreement. The summary shows coverage of expected failures separately and counts exchanges between `passed` and `inapplicable` as agreement. Only documented external stylesheet and Shadow DOM skips can be excluded as `cantTell`. Missing observations, unexpected skips and runtime errors fail the gate.

Found a bug or have a suggestion? [Open an issue](https://github.com/AccessLint/accesslint/issues).

## License

MIT

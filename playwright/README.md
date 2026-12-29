# @accesslint/playwright

[![npm version](https://badgen.net/npm/v/@accesslint/playwright)](https://www.npmjs.com/package/@accesslint/playwright)

Accessibility assertions for Playwright. Adds a `toBeAccessible()` matcher powered by [AccessLint](https://www.accesslint.com?ref=readme_playwright) that checks for WCAG 2.2 Level A and AA violations.

## Installation

```sh
npm install --save-dev @accesslint/playwright
```

`@playwright/test` >= 1.40 is required as a peer dependency.

## Setup

Import `@accesslint/playwright` in your test file to auto-register the `toBeAccessible()` matcher:

```ts
import "@accesslint/playwright";
```

### Manual registration

If you prefer to register the matcher yourself:

```ts
import { accesslintMatchers } from "@accesslint/playwright/matchers";
import { expect } from "@playwright/test";

expect.extend(accesslintMatchers);
```

## Usage

### Observe interactions

Use `@accesslint/playwright/observe` with a Playwright page to follow the effects of each action. This entry point works without registering test matchers or installing `@playwright/test`.

```ts
import { observePage } from "@accesslint/playwright/observe";

const session = await observePage(page, {
  onEvent(event) {
    if (event.type === "preview") console.log(event.id, event.focus);
    else console.log(event.id, event.report.audit);
  },
});

try {
  const report = await session.act("open", () =>
    page.getByRole("button", { name: "Options" }).click(),
  );
  if (!report.settled) await session.act("recheck");
} finally {
  await session.close();
}
```

`session.initial` is the first report, with ID `0`. Each `act(id, perform)` runs the action once and starts a capture. With `onEvent`, a focus preview is delivered while the page settles, followed by a report with the same ID. Await each call, including asynchronous event handlers, before the next action. Call `act(id)` to inspect the current page without repeating an interaction.

A timeout produces a pending report and preserves the previous settled baseline. Navigation to a new document starts a new baseline. A same-document route change keeps the comparison. If an event handler fails, the action rejects and the next capture starts fresh.

See [Core observations](https://github.com/AccessLint/accesslint/blob/main/core/README.md#observe-changes-after-an-action) for timing options, the meaning of focus estimates and the report fields. Review the page text and paths in events before sending them to external services.

### Page-level assertions

```ts
import { test, expect } from "@playwright/test";
import "@accesslint/playwright";

test("homepage is accessible", async ({ page }) => {
  await page.goto("https://example.com");
  await expect(page).toBeAccessible();
});
```

### Scoping to a locator

The matcher accepts a `Locator` to scope violations to a specific region of the page:

```ts
test("navigation is accessible", async ({ page }) => {
  await page.goto("https://example.com");
  await expect(page.locator("nav")).toBeAccessible();
});
```

### Yielding during large audits

For a responsive browser during a long audit, opt into async batching on a page or locator.

```ts
await expect(page).toBeAccessible({ asyncAudit: true });
const result = await accesslintAudit(page.locator("main"), { asyncAudit: true });
```

Both calls use the same rules and result format as the default audit. The engine aims to yield every 12 ms while processing the document, including each audited frame. An individual check can take longer. The separate shadow-root sweep still runs synchronously. Yielding can increase elapsed time.

Wait for the UI state you want to test. If the DOM changes during the audit, Playwright waits for the page to settle and retries once. If it changes again, the assertion fails without writing a snapshot. The observer covers markup, text and attributes in the document and existing open shadow roots included in the audit. Changes to layout or JavaScript properties alone can go undetected.

## Options

```ts
await expect(page).toBeAccessible({
  /** Rule IDs to disable for this assertion. */
  disabledRules: ["distinguishable/color-contrast"],

  /** Include AAA-level rules (excluded by default). */
  includeAAA: true,

  /** Skip page-level rules — defaults to true for Locator targets. */
  componentMode: true,

  /** Translated rule messages (e.g. "en", "es"). */
  locale: "es",

  /** Minimum impact that causes failure. "minor" (default) fails on anything. */
  failOn: "serious",

  /** Audit iframe content as well as the top-level page. */
  includeFrames: true,

  /** Audit shadow DOM content. */
  includeShadowDom: true,

  /** Compare against a baseline instead of asserting zero violations. */
  snapshot: "dashboard",

  /** Where to store snapshot files. Defaults to {cwd}/accessibility-snapshots/. */
  snapshotDir: "./test/a11y-snapshots",
});
```

| Option             | Description                                                                      |
| ------------------ | -------------------------------------------------------------------------------- |
| `disabledRules`    | Rule IDs to skip for this assertion.                                             |
| `includeAAA`       | Include AAA-level rules (excluded by default).                                   |
| `componentMode`    | Skip page-level rules. Defaults to `true` for Locator targets, `false` for Page. |
| `locale`           | Language for violation messages.                                                 |
| `failOn`           | Minimum impact to fail on: `critical`, `serious`, `moderate`, `minor`.           |
| `asyncAudit`       | Yield between batches of checks. Defaults to `false`.                            |
| `includeFrames`    | Also audit iframe content.                                                       |
| `includeShadowDom` | Also audit shadow DOM content.                                                   |
| `snapshot`         | Compare against a baseline; see [Snapshot baselines](#snapshot-baselines) below. |
| `snapshotDir`      | Directory for snapshot files.                                                    |

> `additionalRules` (supported by `@accesslint/jest` and `@accesslint/vitest`) isn't available here yet — rule functions can't cross the browser-page boundary. Let us know if you need it.

### Snapshot baselines

When you have existing violations that can't be fixed immediately, snapshot baselines let you track them without blocking your test suite. The first run captures a baseline; subsequent runs only fail if **new** violations appear:

```ts
await expect(page).toBeAccessible({ snapshot: "dashboard" });
```

Snapshots are stored in `accessibility-snapshots/` and should be committed to version control. Violations are identified by a tiered multi-signal matcher from [`@accesslint/heal-diff`](../heal-diff): exact Playwright locator first, then anchor attribute, then ARIA role + name, then HTML fingerprint, then relative-location. When a later tier matches the baseline auto-heals to the new selector and the test still passes; a `"healed"` event is logged to `.history.ndjson`.

Per-violation PNG screenshots are captured by default into `<snapshotName>-screenshots/` alongside the JSON. When a violation can't heal but weaker signals suggest it's the same element in a new place, the failure output prints baseline and current screenshot paths so you can confirm visually. Disable with `toBeAccessible({ snapshot: "x", visualSnapshots: false })`.

When violations are fixed, the baseline ratchets down automatically. To force-update all snapshots to the current state:

```sh
npx playwright test -u
# or
ACCESSLINT_UPDATE=1 npx playwright test
```

### Snapshot history

When you create, ratchet down, force-update, or heal a baseline, the matcher appends a record to `accessibility-snapshots/.history.ndjson`. You can commit this file alongside the baseline JSON files.

### Standalone function

For more control, use `accesslintAudit` directly to get the full audit result:

```ts
import { accesslintAudit } from "@accesslint/playwright";

test("check specific violations", async ({ page }) => {
  await page.goto("https://example.com");
  const result = await accesslintAudit(page);
  console.log(result.violations);
});
```

### Outside the test runner

The root entry registers `toBeAccessible()` with Playwright's `expect` when it
loads, so it needs `@playwright/test`. Code driving raw `playwright` — a
crawler, a scanning service, a script — imports the audit layer from
`@accesslint/playwright/audit` instead, which has no import-time side effects
and only needs `@playwright/test` for types:

```ts
import { chromium } from "playwright";
import {
  accesslintAudit,
  auditFrames,
  auditShadowDom,
  ensureInjected,
  waitForPageSettle,
} from "@accesslint/playwright/audit";

const page = await (await chromium.launch()).newPage();
await page.goto("https://example.com");
await waitForPageSettle(page);
const result = await accesslintAudit(page);
```

`accesslintAudit` walks the main document, shadow roots, and frames in one
call. The pieces are exported individually for callers who need to compose the
traversal themselves — to time-box each phase against a wall-clock budget, say,
since `auditShadowDom` runs a cold-cache rule sweep per shadow root. Call
`ensureInjected(target)` before `auditShadowDom`; `auditFrames` injects into
each frame itself and takes `{ sameOriginOnly: true }` to skip third-party
frames.

### Failure messages

Failures include impact, WCAG criterion, level, selector, and — when available — remediation guidance:

```
Expected no accessibility violations, but found 2:

  [critical] text-alternatives/img-alt (WCAG 1.1.1, A) — Images must have alternate text
    selector: body > img

  [serious] distinguishable/color-contrast (WCAG 1.4.3, AA) — Text must have sufficient color contrast
    selector: p.subtitle
```

## What it checks

The matcher runs WCAG 2.2 Level A and AA rules via [`@accesslint/core`](../core), covering images, forms, ARIA attributes, color contrast, landmarks, links, tables, document language, and more. See the [core rules table](../core/README.md#rules) for the full list.

## TypeScript

Types are included. Importing the package augments Playwright's `expect` with `toBeAccessible()` automatically.

## License

MIT

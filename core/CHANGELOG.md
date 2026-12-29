# Changelog

## Unreleased

- Added `@accesslint/core/observe` for action-by-action comparisons of accessibility findings, controls and keyboard focus. Reuse completed audits with `record()` or wait for the page to settle with `observe()`.

## @accesslint/core v1.1.0

Check a single component without removing it from the page. Pass `root` to `runAudit`, `runAuditAsync`, or `createChunkedAudit` to report issues only on that element and its descendants. Core still uses labels and ancestors outside the component when checking it.

For example, [check an open dialog](https://github.com/AccessLint/accesslint/blob/core/v1.1.0/core/README.md#check-a-component) without reporting issues elsewhere on the page.

```js
const dialog = document.querySelector("dialog[open]");
if (dialog) {
  const results = runAudit(document, { root: dialog });
  console.log(results);
}
```

For a live preview, pass the same `root` to `createChunkedAudit()` and [show new findings after each batch](https://github.com/AccessLint/accesslint/blob/core/v1.1.0/core/README.md#browser-extension). Omit `root` to keep checking the whole document.

## @accesslint/core v1.0.0

`@accesslint/core` helps you catch accessibility issues in web pages and components as you build them. One call to `runAudit(document)` checks for problems like unnamed buttons and hard-to-read text, points you to the affected elements, and suggests fixes where possible. The JavaScript library includes 95 rules and has no runtime dependencies.

Like [axe-core](https://github.com/dequelabs/axe-core), AccessLint checks the DOM for accessibility issues. axe-core runs audits asynchronously. In tests, AccessLint’s synchronous `runAudit()` lets you assert the results before changing the page. In a browser extension, `runAuditAsync()` gives the browser time to handle clicks and keystrokes between batches. Use `createChunkedAudit()` to schedule the batches yourself.

### Audit speed and browser responsiveness

In the [December 27 benchmark](https://www.accesslint.com/core/benches/), both tools finished auditing 3,571 of 5,000 pages. The median audit took **53 ms with AccessLint** and **333 ms with axe-core**. AccessLint finished sooner on 3,541 pages. Comparing times page by page, axe-core took a median of **5.46 times as long** as AccessLint.

During the audits, Chromium recorded a long task on **4.59% of pages with AccessLint** and **91.91% with axe-core**. A long task keeps the browser’s main thread busy for at least 50 ms, which can delay clicks and keystrokes. Other scripts on the page can contribute to these delays.

| Measure                    | AccessLint 1.0.0 | axe-core 4.14.1 |
| -------------------------- | ---------------: | --------------: |
| 95th percentile audit time |           468 ms |        1,554 ms |
| Median total blocking time |             0 ms |        232.9 ms |
| Browser bundle             |        172.88 kB |       653.78 kB |
| Browser bundle with gzip   |         52.52 kB |       182.61 kB |

The [benchmark](https://github.com/AccessLint/accesslint/actions/runs/52034465255) timed `runAuditAsync()` and `axe.run()` on the same main document using each tool’s default rules. Times include pauses between batches and exclude page loads and script injection.

Across eight WCAG criteria, the tools overlapped on 83% of the cases AccessLint flagged and 95% of those axe-core flagged. Each page counts once per criterion. For example, both tools can flag low contrast on a page while pointing to different text. Overlap alone can’t establish which findings are correct. See the [AccessLint benchmarks](https://www.accesslint.com/core/benches/) for results by page size and examples by criterion.

### Getting started

Install with `npm install @accesslint/core@1.0.0`. To check the current page and see which elements need attention, run this in your browser app.

```js
import { runAudit } from "@accesslint/core";

const { violations, skippedRules } = runAudit(document);
console.table(violations.map(({ selector, message }) => ({ selector, message })));
if (skippedRules.length) console.warn(skippedRules);
```

These packages use AccessLint under the hood. Each pins its own version of Core, so look for a separate update to get the 1.0 checks in your integration.

- Add accessibility checks to [Jest](https://www.npmjs.com/package/@accesslint/jest), [Vitest](https://www.npmjs.com/package/@accesslint/vitest), or [Playwright](https://www.npmjs.com/package/@accesslint/playwright) tests.
- Check components in [Storybook](https://www.npmjs.com/package/@accesslint/storybook-addon) or scan [JSX and TSX source](https://www.npmjs.com/package/@accesslint/source) without running the component.
- Audit a URL or HTML file with the [CLI](https://www.npmjs.com/package/@accesslint/cli), or use the [AccessLint skills](https://github.com/AccessLint/skills#accesslint) with a coding assistant.

### What’s new since [v0.21.0](https://github.com/AccessLint/accesslint/releases/tag/core/v0.21.0)

- **Cancellable audits.** Use `await runAuditAsync(document, { signal: controller.signal })` with an `AbortController`. If a live preview changes, call `controller.abort()` and check the new page once it settles. Long checks such as contrast can now pause partway through a rule.
- **Web components.** Link name and text contrast checks now look inside open shadow roots by default. They follow content assigned to slots, so a link can get its name from the text you put inside a component.
- **Contrast in forms and numbers.** AccessLint checks prices like `$19.99`, text you type, visible placeholders, and selected options. It leaves field values out of the HTML snippets in contrast reports.
- **ARIA references and labels.** An expanded button pointing to a missing panel now reports the broken `aria-controls` reference. A collapsed button can still load its panel on demand. AccessLint also flags labels on generic `<div>` elements that can’t be named.

### Fixes

This release resolves [37 regressions](https://github.com/AccessLint/accesslint/pull/88) and improves how the following checks work.

- **Visible labels.** A button that says “Submit now” but has `aria-label="Submit"` now fails the label check. Remove the redundant attribute so people can use the words they see to activate the button by voice.
- **Accessible names.** A search icon with `alt="Search"` can supply a form label. An open dialog needs an explicit name. For example, use `aria-labelledby="settings"` to connect it to `<h2 id="settings">Settings</h2>`.
- **Widgets.** A combobox can point to a popup elsewhere on the page with `aria-controls`. Menu items can belong to a menu through `aria-owns`. Empty spinbuttons can omit `aria-valuenow`.
- **Text and layout.** Contrast checks account for transparency, text shadows, and visible text marked `aria-hidden="true"`. Link colors are compared with nearby words in the same block. Spacing checks respect styles on child elements and recognize wrapped text in horizontal scrollers.
- **Keyboard access.** A permanent border no longer counts as a focus indicator when an inline style removes the outline. Focus checks skip disabled controls and still check buttons marked `aria-disabled="true"` that you can reach with Tab. For a scrollable panel, try Tab and the arrow keys before adding `tabindex`.
- **Hidden content.** ARIA checks account for closed disclosures and inactive content behind a modal. A closed `<details>` element’s visible summary and the active dialog still get checked.
- **Page structure and navigation.** Hidden main landmarks no longer count toward the page total. An SVG title can’t stand in for the page title. A broken link earlier on the page no longer masks a working “Skip to content” link.
- **Frames, images, and audio.** A loading frame no longer stops checks on later frames. AccessLint catches unnamed image-map links in Chromium and rejects empty or broken transcript references.
- **Custom rules.** Regular expressions now start fresh for each element, so identical values produce consistent results.

### Upgrading from v0.21.0

All 95 rule IDs and public exports remain available. Existing audit calls and one-argument custom rules still work. **Run both sides of any baseline comparison with 1.0.0** so changes in the audit engine don’t look like changes in your app.

- **Shadow DOM.** To skip targets inside shadow roots, pass `{ includeShadowDom: false }` to any of the three audit functions. Slotted light DOM content can still be checked. Custom rules can read the setting through the new optional second argument to `Rule.run(doc, options)`. Update tests that check the exact argument list.
- **Stored results.** Review snapshots and selector-based suppressions. For `<button title="Details">Order</button>`, `getAccessibleName()` now returns `Order`. When two elements share an ID, the selector and HTML now point to the affected element. Because `diffAudit()` matches by rule ID and selector, a corrected selector can put the same issue in both `fixed` and `added`.

## @accesslint/core v1.0.0-rc.2 (Prerelease)

Install with `npm install @accesslint/core@1.0.0-rc.2`.

RC.2 catches more hard-to-read text and cuts down on warnings for controls people can’t reach.

### What’s new

- **Contrast in forms and numbers.** AccessLint now checks text you type, placeholders, selected options, and numbers like `$19.99`. It leaves field values out of the HTML shown in contrast reports.

### Fixes

- **Faded text.** AccessLint now accounts for text shadows and transparency, such as gray prices inside a faded card.
- **Dialogs and expandable sections.** When a modal opens, AccessLint checks the active dialog and skips inactive controls behind it. In a closed `<details>` section, it still checks the visible summary.
- **Keyboard navigation.** Focus checks skip disabled buttons. They still check a button marked `aria-disabled="true"` if you can Tab to it.
- **Labels and links.** An image with `alt="Search"` can label a search field. A broken link earlier on the page no longer hides a working “Skip to content” link.
- **Fewer false alarms.** An unused CSS variable like `--letter-spacing` no longer triggers a spacing warning. Custom rules that use regular expressions now check each element from the start.

## @accesslint/core v1.0.0-rc.1 (Prerelease)

Install the release candidate with `npm install @accesslint/core@1.0.0-rc.1`.

AccessLint now finds unnamed links and low-contrast text inside web components, catches dialogs that lack an explicit name, and points duplicate-ID findings at the affected element.

You can keep using all 95 rule IDs and every named export from [v0.21.0](https://github.com/AccessLint/accesslint/releases/tag/core%2Fv0.21.0). **Review your CI baseline when upgrading.** Run both sides of each comparison with the release candidate so changes in the audit engine don’t look like regressions in your app.

### Breaking changes

- **Shadow DOM coverage is on by default.** Link name and text contrast checks now enter open shadow roots. Pass `{ includeShadowDom: false }` to `runAudit()` or `createChunkedAudit()` to skip targets inside those roots. Slotted light DOM content remains eligible.
- **Stored selectors can change.** If two sibling spans share `id="city"`, `getSelector()` can now return `body > span:nth-of-type(2)` for the second span. Because `diffAudit()` matches by rule ID and selector, a change from `#city` can put the same issue in both `fixed` and `added`. Review selector-based suppressions.
- **Accessible names can change.** Check snapshots and custom rules using `getAccessibleName()` or `getAccessibleTextContent()`. For `<button title="Details">Order</button>`, the result of `getAccessibleName()` changes from `Details` to `Order`.
- **Browser bundle compatibility.** The standalone `@accesslint/core/iife` bundle now uses optional chaining (`?.`). Transpile it before serving it to browsers that cannot parse this syntax.

### Additions

- **Web components.** `navigable/link-name` resolves labels within each shadow root. AA and opt-in AAA contrast checks follow slots and account for the host’s background. Use `querySelectorShadowAware("#nav >>> #home")` to locate a link inside a component.
- **Custom rules.** Both audit APIs pass the new `AuditOptions.includeShadowDom` setting to `Rule.run(doc, options)`. Existing one-argument rules still work. Update mocks that assert the exact argument list.
- **ARIA checks.** Expanded controls and selected tabs get one finding listing all missing `aria-controls` targets. Inactive panels can still load on demand. AccessLint also flags `aria-label` and `aria-labelledby` on visible, generic `<div>` elements.

### Fixes

This release resolves [37 regressions](https://github.com/AccessLint/accesslint/pull/88) identified by the [rule test review](https://github.com/AccessLint/accesslint/pull/84), plus a [Chromium image-map issue](https://github.com/AccessLint/accesslint/issues/85).

#### Names, labels, and relationships

- **Visible labels.** The accessible name must contain the full label as consecutive whole words after normalization. For `<button aria-label="Submit">Submit now</button>`, remove the redundant `aria-label`. Card links can still use their full heading alone. The check ignores visually hidden hints and Material icons rendered as glyphs.
- **Dialogs and links.** Dialogs and alert dialogs can no longer take their name from body text alone. Use `aria-labelledby` to reference the heading. Hidden dialogs are skipped. A `<noscript>` fallback can no longer mask an unnamed link.
- **Name sources.** Form labels, button text, input button values, and image alternatives take precedence over fallback titles. Text inside an unnamed `role="img"` no longer supplies a button name.
- **Referenced labels.** Directly referenced hidden labels contribute text. Hidden descendants of visible labels are excluded. Missing or empty references no longer mask fields labeled only by a title or placeholder.
- **Widgets.** Comboboxes can control external popups. Missing `aria-controls` now triggers `aria/aria-required-attr`. Menu items can satisfy parent requirements through `aria-owns`. Empty spinbuttons can omit `aria-valuenow`, while sliders still require a value.

#### Contrast and layout

- **Text contrast.** AA and AAA checks include visible text marked `aria-hidden="true"` and skip fully clipped text and SVG metadata. They now check text beside an image or on an opaque button over a video.
- **Links in prose.** The audit compares rendered link colors, including styled spans and translucent text, with visible prose in the same block. Nearby paragraphs no longer affect standalone links.
- **Text spacing.** Letter spacing, word spacing, and line height checks respect descendant overrides. Line height checks recognize wrapped text in horizontal scrollers.

#### Keyboard access

- **Focus indicators.** When an inline style removes the outline, the audit checks readable CSS for a visible change on focus. A permanent border or shadow no longer qualifies.
- **Focus order.** A noninteractive role such as `note` no longer hides an unnecessary `tabindex="0"`. Programmatic focus via `tabindex="-1"` can conflict with a presentational role. Nested `aria-hidden` containers report each focusable target once.
- **Scrolling.** A region with actual overflow can have a tab stop without triggering a focus-order finding. A child with `tabindex="-1"` cannot provide that stop. Some browsers make scrollers focusable automatically. When prompted, test Tab and the arrow keys before adding `tabindex`.

#### Audit targets and page structure

- **Multiline attributes.** Selectors now escape line breaks in attribute values so they still resolve to the affected element.
- **Duplicate IDs.** Synchronous and chunked audits return the visible duplicate’s element, HTML, and selector even when the first match is hidden.
- **Frames and image maps.** A frame without a body no longer interrupts checks of later frames. Chromium’s default styling no longer hides unnamed `<area href>` links from the audit.
- **Landmarks and titles.** Hidden main landmarks no longer count toward the page total. An embedded SVG title cannot satisfy the HTML page-title check. Standalone SVG and XML documents are exempt.
- **Headings.** The heading check compares a bold paragraph’s font size with the text that follows it, reducing false positives on small bold text.
- **Audio transcripts.** A descriptions track alone, a broken `aria-describedby` reference, or an empty referenced element no longer satisfies the transcript check.

### Contributor tooling

The [ACT conformance check](https://github.com/AccessLint/accesslint/pull/106) rejects stale reports, missing or duplicate results, and rules with no evaluated examples. It counts only the final Playwright attempt and lists exclusions separately. The threshold remains 80% per rule. Run `bunx turbo run act --filter=@accesslint/core` from the repository root. Direct Playwright runs leave the full report untouched.

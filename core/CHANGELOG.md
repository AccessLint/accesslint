# Changelog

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

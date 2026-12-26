# Web benchmark

Run **Web Benchmark** on `main` with the default inputs to refresh the published comparison. A successful `@accesslint/core` release starts the same workflow automatically, using the released commit. Feature branches and runs with custom settings can test the runner without changing the website.

The standard run audits 5,000 origins with seed 42, concurrency 5 and a 15,000 ms timeout. The aggregate job checks the shared sample, tested versions, paired timings and criterion counts before preparing `bench-data.json`. Only the summary and the eight criterion pages go to the `gh-pages` branch. Raw records stay in the workflow artifacts. The website checks for newer results and rebuilds the last published website revision.

Run `bun run test` and `bun run typecheck` here to check the runner and exporter. To reproduce the export at the tested commit, download `web-bench-results` and `web-bench-sample` into `bench/results/`, set `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT` to the source run and attempt, and run `node scripts/export-bench-data.mjs`.

## Investigating disagreements

The aggregate summary counts shared and tool-specific WCAG findings by page and by distinct DOM element within each criterion. Only pages where both audits succeeded contribute. Rules without a WCAG mapping and findings without a resolved element are counted separately. A shared element can have different issues, and a disagreement alone cannot establish which result is correct.

Before each pair of audits the runner waits for one second without changes to the document's child nodes, text or attributes, up to three seconds. If the page navigates during capture, the runner discards any interrupted pair, checks the new HTTP response and restarts setup once on the new document.

If a violation points to a detached element or a new element in the main document, the runner discards the pair and retries once in the same order. Only the final pair contributes timings and findings. Setup and both attempts share the original page deadline. Look for `auditAttempts: 2` in the raw records to identify retries. Pages with changed targets on both attempts receive an `Unstable DOM` error and are excluded from comparisons.

This check tracks element identity. Text, attributes and styling can still change on an existing target during an audit.

Enable **evidence** on a manual workflow run or run `bun run bench:web -- --size=10 --seed=42 --evidence` from this directory after building core and installing Chromium. To reuse a saved sample, add `--sample=sample.json` and set `--size` to its length. Run `bun run test:browser` to check both modes against a local test page.

Each output file has a separate `.evidence.jsonl` file in evidence mode. Within a page, compare non-null `elementId` values across tools. IDs start over on each page. Use selectors and snippets to locate findings on another visit. The `visible` field records Chromium's `checkVisibility` after both scans, which can miss clipping and offscreen content. Review axe's `axeIncomplete` and AccessLint's `alSkippedRules` separately from violations.

Evidence can contain page content, attributes and URLs. Use public samples appropriate for the artifact audience. GitHub Actions retains the separate `web-bench-evidence-*` artifacts for seven days. Collecting all axe incomplete results can affect timing, so evidence runs cannot be combined with standard runs or published as performance results.

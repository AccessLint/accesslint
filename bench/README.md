# Web benchmark

Run **Web Benchmark** on `main` with the default inputs to refresh the published comparison. A successful `@accesslint/core` release starts the same workflow automatically, using the released commit. Feature branches and runs with custom settings can test the runner without changing the website.

The standard run audits 5,000 origins with seed 42, concurrency 5 and a 15,000 ms timeout. The aggregate job checks the shared sample, tested versions, paired timings and criterion counts before preparing `bench-data.json`. Only the summary and the eight criterion pages go to the `gh-pages` branch. Raw records stay in the workflow artifacts. The website checks for newer results and rebuilds the last published website revision.

Run `bun run test` and `bun run typecheck` here to check the runner and exporter. To reproduce the export at the tested commit, download `web-bench-results` and `web-bench-sample` into `bench/results/`, set `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT` to the source run and attempt, and run `node scripts/export-bench-data.mjs`.

## Comparing audit time

The web benchmark resolves `axe-core@latest` from npm once per run. All shards receive the same minified script and package manifest with the sample. Each result records both versions and the sizes of the browser scripts, uncompressed and gzipped at level 9. To reproduce the runner with a saved sample artifact, extract it to `bench/results` and run this from `bench` after building the tested commit and installing Chromium.

```sh
BENCH_AXE_DIR=results/node_modules/axe-core bun run bench:web -- --sample=results/sample.json --size=5000 --concurrency=5 --timeout=15000
```

Both engines run their own default rules on the same top-level document. Coverage differs. We call `runAudit(document)` and `axe.run(document, { resultTypes: ["violations"], elementRef: true, iframes: false })`. Both can check iframe elements. We skip traversing their child documents. Each pair runs in random order, recorded as `axeFirst`. The runner records the number of frame elements in the initial document as `frameCount`.

We measure elapsed time with `performance.now()` inside Chromium until each call completes. Navigation, script injection and comparing findings fall outside the timer. For each page where both tools finish, we divide axe-core time by AccessLint time. The median of those ratios describes the typical page. We also report the median of the paired differences, each engine’s median and 95th percentile, and results grouped by the initial element count in the main document. The legacy `axeSpeedup` field remains the ratio of the two medians for older website builds.

Live pages and runner load vary. For repeated trials on fixed pages, setup costs and estimates of main-thread blocking, use the [controlled benchmark](CONTROLLED.md).

## Investigating disagreements

The aggregate summary counts shared and tool-specific WCAG findings by page and by distinct DOM element within each criterion. Only pages where both audits succeeded contribute. Rules without a WCAG mapping and findings without a resolved element are counted separately. A shared element can have different issues, and a disagreement alone cannot establish which result is correct.

Before each pair of audits the runner waits for one second without changes to the document's child nodes, text or attributes, up to three seconds. If the page navigates during capture, the runner discards any interrupted pair, checks the new HTTP response and restarts setup once on the new document.

If a violation points to a detached element or a new element in the main document, the runner discards the pair and retries once in the same order. Only the final pair contributes timings and findings. Setup and both attempts share the original page deadline. Look for `auditAttempts: 2` in the raw records to identify retries. Pages with changed targets on both attempts receive an `Unstable DOM` error and are excluded from comparisons.

This check tracks element identity. Text, attributes and styling can still change on an existing target during an audit.

Enable **evidence** on a manual workflow run or run `bun run bench:web -- --size=10 --seed=42 --evidence` from this directory after building core and installing Chromium. To reuse a saved sample, add `--sample=sample.json` and set `--size` to its length. Run `bun run test:browser` to check both modes against a local test page.

Each output file has a separate `.evidence.jsonl` file in evidence mode. Within a page, compare non-null `elementId` values across tools. IDs start over on each page. Use selectors and snippets to locate findings on another visit. The `visible` field records Chromium's `checkVisibility` after both scans, which can miss clipping and offscreen content. Review axe's `axeIncomplete` and AccessLint's `alSkippedRules` separately from violations.

Evidence can contain page content, attributes and URLs. Use public samples appropriate for the artifact audience. GitHub Actions retains the separate `web-bench-evidence-*` artifacts for seven days. Collecting all axe incomplete results can affect timing, so evidence runs cannot be combined with standard runs or published as performance results.

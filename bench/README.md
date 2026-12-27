# Web benchmark

Run **Web Benchmark** on `main` with the default inputs to refresh the published comparison. A successful `@accesslint/core` release starts the same workflow automatically, using the released commit. Feature branches and runs with custom settings can test the runner without changing the website.

The standard run audits 5,000 origins with seed 42, concurrency 5 and a 15,000 ms timeout. The aggregate job checks the shared sample, tested versions, paired timings and criterion counts before preparing `bench-data.json`. Only the summary and the eight criterion pages go to the `gh-pages` branch. Raw records stay in the workflow artifacts. The website checks for newer results and rebuilds the last published website revision.

Run `bun run test` and `bun run typecheck` here to check the runner and exporter. To reproduce the export at the tested commit, download `web-bench-results` and `web-bench-sample` into `bench/results/`, set `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT` to the source run and attempt, and run `node scripts/export-bench-data.mjs`.

## Comparing the async browser APIs

The web benchmark resolves `axe-core@latest` from npm once per run. All shards receive the same minified script and package manifest with the sample. Each result records both versions and the sizes of the browser scripts, uncompressed and gzipped at level 9. To reproduce the runner with a saved sample artifact, extract it to `bench/results` and run this from `bench` after building the tested commit and installing Chromium.

```sh
BENCH_AXE_DIR=results/node_modules/axe-core bun run bench:web -- --sample=results/sample.json --size=5000 --concurrency=5 --timeout=15000
```

Both engines run their own default rules on the same top-level document. Coverage differs. The runner awaits `axe.run(document, { resultTypes: ["violations"], elementRef: true, iframes: false })` and `runAuditAsync(document, { budgetMs: 12, signal })` one at a time in random order, recorded as `axeFirst`. Both can check iframe elements. The runner skips child documents and records the initial frame count as `frameCount`. AccessLint aims to yield every 12 ms. Individual operations can take longer.

The standard run allows 15 seconds for navigation, 12 seconds per audit and 30 seconds overall per page. The runner records page failures, including hard timeouts and unstable documents, separately. Each engine’s completion rate divides successful audits by the number of pages that returned both engine statuses, including engine errors. Timing, responsiveness and coverage use only pages where both engines succeeded.

## Timing and responsiveness

Both engines use the [same browser instrumentation](src/measure-audit.ts). The raw records contain `axeTiming`, `alTiming` and the settings in `asyncProtocol`. The aggregate summary includes `performance.asyncAudits`. Older runs used synchronous AccessLint and lack these measurements. Keep those results separate.

| Measure                   | How Chromium measures one audit                                                                                                                                         | Summary across paired pages      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Elapsed time              | `performance.now()` from invocation until the result is ready, including yields. Navigation, injection and comparing findings are outside this interval.                | Mean, median and 95th percentile |
| Total blocking time       | Clip each observed long task to the audit interval and sum the time beyond 50 ms per task.                                                                              | Median                           |
| Longest long task         | Longest clipped task lasting at least 50 ms, or zero if none qualifies.                                                                                                 | 95th percentile                  |
| Audits without long tasks | No observed task occupied at least 50 ms of the audit.                                                                                                                  | Count divided by paired pages    |
| Peak timer delay          | Largest gap between ticks of a 4 ms timer, minus 4 ms, floored at zero. Include the intervals from audit start to the first tick and from the final tick to completion. | 95th percentile                  |

The timer also captures a blocked audit that finishes before its first tick. Several short tasks can delay one tick. The timer and Chromium’s long task observer can pick up unrelated page activity and runner load. These measurements estimate responsiveness. Measuring a specific user interaction requires a separate test.

For each paired page, divide axe-core time by AccessLint time. The median of those ratios describes the typical page. The report also gives the median paired difference and groups results by the initial element count in the main document. Each group includes the median ratio, mean durations and counts of audits without long tasks. The legacy `axeSpeedup` field remains the ratio of the two medians for older website builds.

Use the [controlled benchmark](CONTROLLED.md) for repeated trials on fixed pages and separate setup timings.

## Estimating test suite costs

For a browser suite that calls these APIs directly, multiply each engine’s mean elapsed time by the number of audits to estimate total audit work. Count each audited state in an end-to-end test. For a browser integration test, choose pages of similar size or measure your own fixture. The default AccessLint Playwright and Jest matchers call the synchronous engine. Use timings from your own tests for those matchers and for simulated DOM environments.

For each CI job, add that job’s audit work to the time spent on setup and other tests. For jobs running in parallel, the slowest job determines when the group finishes. Apply your provider’s billing increments to each job before adding the cost across jobs and runs. Faster audits can leave the bill unchanged if both durations round to the same increment or included usage covers the work.

## Investigating disagreements

The aggregate summary counts shared and tool-specific WCAG findings by page and by distinct DOM element within each criterion. Only pages where both audits succeeded contribute. Rules without a WCAG mapping and findings without a resolved element are counted separately. A shared element can have different issues, and a disagreement alone cannot establish which result is correct.

Before each pair of audits the runner waits for one second without changes to the document's child nodes, text or attributes, up to three seconds. If the page navigates during capture, the runner discards any interrupted pair, checks the new HTTP response and restarts setup once on the new document.

If a violation points to a detached element or a new element in the main document, the runner discards the pair and retries once in the same order. Only the final pair contributes timings and findings. Setup and both attempts share the original page deadline. Look for `auditAttempts: 2` in the raw records to identify retries. Pages with changed targets on both attempts receive an `Unstable DOM` error and are excluded from comparisons.

This check tracks element identity. Text, attributes and styling can still change on an existing target during an audit.

Enable **evidence** on a manual workflow run or run `bun run bench:web -- --size=10 --seed=42 --evidence` from this directory after building core and installing Chromium. To reuse a saved sample, add `--sample=sample.json` and set `--size` to its length. Run `bun run test:browser` to check both modes against a local test page.

Each output file has a separate `.evidence.jsonl` file in evidence mode. Within a page, compare non-null `elementId` values across tools. IDs start over on each page. Use selectors and snippets to locate findings on another visit. The `visible` field records Chromium's `checkVisibility` after both scans, which can miss clipping and offscreen content. Review axe's `axeIncomplete` and AccessLint's `alSkippedRules` separately from violations.

Evidence can contain page content, attributes and URLs. Use public samples appropriate for the artifact audience. GitHub Actions retains the separate `web-bench-evidence-*` artifacts for seven days. Collecting all axe incomplete results can affect timing, so evidence runs cannot be combined with standard runs or published as performance results.

# Controlled browser benchmark

Use this suite to compare specific workloads across changes on the same machine. Keep the browser, axe-core version, system load and power settings consistent.

From the repository root, run

```sh
bun install --frozen-lockfile
bun run --cwd core build
cd bench
bunx playwright install chromium
bun run bench:controlled
```

By default the command resolves `axe-core@latest` from npm before starting Chromium. Use `BENCH_AXE_DIR=node_modules/axe-core bun run bench:controlled` to reuse the lockfile version without downloading a package. The runner verifies both injected versions and writes them, the browser environment, summaries and unrounded trial data to `bench/results/controlled.json`.

## Workloads

Chromium runs offline at 1280 × 720. The fixtures cover a small form with unlabeled controls, a page that builds 60 open shadow roots alongside an iframe, and a 600-row table containing low-contrast text. Each engine uses its default rules on the top document. Their coverage differs. The runner awaits `axe.run` with `resultTypes: ["violations"]`, `elementRef: true` and `iframes: false`, and `runAuditAsync` with a 12 ms budget. Each audit has a 12 second timeout.

Each fixture runs ten pairs in sequence. The engines alternate going first. Each engine gets its own fresh browser context with the same HTML. Two audits run in that context, first after injection and then again on the same document. The Chromium process stays open between trials.

## Reading the results

Setup measures inline script insertion and execution. It excludes file reads, transfer and fixture creation. The [shared browser measurements](README.md#timing-and-responsiveness) include elapsed time through completion, total blocking time, the longest observed long task and peak delay of a 4 ms timer. The JSON records the budget and timer interval in `asyncProtocol`.

Read the first and repeat audits separately. Setup, elapsed and blocking times each show the median of ten trials. The report also counts audits without long tasks and shows the 95th percentile of elapsed time, longest long task and peak timer delay. With ten trials, the nearest-rank 95th percentile is the largest observation. A zero longest task means no observed task occupied at least 50 ms of the audit.

For each pair, divide the axe-core duration by the AccessLint duration. The paired ratio is the median of these ten ratios. A value above 1 means AccessLint took less time. The lower and upper bounds are the second and ninth sorted ratios. Under independent, identically distributed sampling, these give a conservative 95% confidence interval for the median on that fixture. Repeated trials on one machine can share sources of noise. Use the live web benchmark for estimates across websites.

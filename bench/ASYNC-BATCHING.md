# Async audit comparison

Build the base revision and copy its `core/dist/index.iife.js` to a separate path. Build the candidate with `bun run --cwd core build`. From `bench/`, run the comparison with Chromium installed.

```sh
mkdir -p results
node --import tsx scripts/async-batching.mjs /tmp/base.js ../core/dist/index.iife.js results/sweep.jsonl
FIXTURES=table REPEATS=40 MODES=sync,async12,public12 node --import tsx scripts/async-batching.mjs /tmp/base.js ../core/dist/index.iife.js results/table.jsonl
FIXTURES=table PROBE=1 MODES=async12,timer12 node --import tsx scripts/async-batching.mjs /tmp/base.js ../core/dist/index.iife.js results/probe.jsonl
```

The first line records the browser, viewport, bundle paths, byte sizes and SHA-256 hashes. Set `BASELINE_COMMIT` and `CANDIDATE_COMMIT` to include revision IDs. Choose a new output file for each run. Each subsequent line records one fixture and mode per round. Compare the first and second measurements separately. The runner reverses order each round and uses a fresh offline context per mode. It checks each result against a synchronous baseline on that document after timing.

The two controls are synchronous and manual 12 ms chunks with a zero-delay timer. Candidate modes include sync, manual chunks, and async via `MessageChannel` or timers. Numeric suffixes select the budget in milliseconds. Timing hooks wrap the scheduler bindings for that bundle only. Use `public12` to check wall time without the hooks. Report median elapsed time, median blocking time and the nearest-rank p95 of each audit's longest uninterrupted slice. The probe schedules a zero-delay timer immediately before the audit. It measures when another task gets a turn, which can differ from actual input latency.

To compare two builds that both expose `runAuditAsync`, set `BASE_ASYNC=1` and use the same budget on both. For example, `BASE_ASYNC=1 BUDGET=12 MODES=sync,async12 FIXTURES=nested,labels,wide` compares the same scheduling policy across nested controls, multiply labelled fields and a large text-free tree. The initial selector query and a single element check can still exceed the deadline.

## Interactive budgets

The `ariaSmall` and `aria` fixtures contain 1,200 and 6,000 buttons respectively. They exercise invalid attribute names, invalid values, missing controls and prohibited labels on visible and hidden elements. Compare the two builds at 12 ms first to isolate changes to the shared scan. Then compare the candidate at 12 and 6 ms, keeping the timer fallback separate.

```sh
BASE_ASYNC=1 BUDGET=12 MODES=sync,async12,async6,timer12,timer6 FIXTURES=aria,ariaSmall,table,forms,components REPEATS=20 node --import tsx scripts/async-batching.mjs /tmp/base.js ../core/dist/index.iife.js results/interactive.jsonl
```

## Live replay

Pass a fourth file containing an array of objects with an `origin` URL. This mode makes network requests to those sites.

```sh
BUDGET=12 node --import tsx scripts/async-batching.mjs /tmp/base.js ../core/dist/index.iife.js results/live.jsonl results/sample.json
```

Five pages run concurrently. Each page uses the web benchmark's navigation and stabilization checks. Order alternates by sample index. Each build runs once per attempt on the same document. Mutations in the document and open shadow roots trigger a retry, except for the engine's temporary empty div used to detect pseudo-element support. CSS animation and late-loading fonts may still change results. Investigate mismatches on a stable reproduction. Report errors, pages with fewer than ten elements, and mismatches separately.

Set `BALANCED=1` for a second replay to check order effects. The runner waits for fonts, pauses existing animations, then measures three pairs. For starting order A, B the full sequence is A, B, B, A, A, B. Keep the first pair separate and compare the per-page averages of the last two measurements for each build. This pass can exclude more pages because the document must stay stable for longer.

With `BASE_ASYNC=1`, the baseline budget defaults to `BUDGET`. Set `BASE_BUDGET` to compare two budgets on the same bundle.

```sh
BALANCED=1 BASE_ASYNC=1 BASE_BUDGET=12 BUDGET=6 node --import tsx scripts/async-batching.mjs ../core/dist/index.iife.js ../core/dist/index.iife.js results/live-budgets.jsonl results/sample.json
```

`match` compares ordered violations including fixes and context, element identity, skipped errors and rule count. A timing row includes wall time, active time, scheduling delay, slices and long-task blocking time in milliseconds. The uninstrumented public mode omits slice metrics. This comparison is independent of the published axe benchmark.

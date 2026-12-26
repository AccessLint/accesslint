# Web benchmark

Run **Web Benchmark** on `main` with the default inputs to refresh the published comparison. A successful `@accesslint/core` release starts the same workflow automatically, using the released commit. Feature branches and runs with custom settings can test the runner without changing the website.

The standard run audits 5,000 origins with seed 42, concurrency 5 and a 15,000 ms timeout. The aggregate job checks the shared sample, tested versions, paired timings and criterion counts before preparing `bench-data.json`. Only the summary and the eight criterion pages go to the `gh-pages` branch. Raw records stay in the workflow artifacts. The website checks for newer results and rebuilds the last published website revision.

Run `bun run test` and `bun run typecheck` here to check the runner and exporter. To reproduce the export at the tested commit, download `web-bench-results` and `web-bench-sample` into `bench/results/`, set `GITHUB_RUN_ID` and `GITHUB_RUN_ATTEMPT` to the source run and attempt, and run `node scripts/export-bench-data.mjs`.

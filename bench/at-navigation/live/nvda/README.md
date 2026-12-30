# NVDA usability benchmark

Can someone distinguish two previews without opening either? After changing a setting, can they confirm the new state without changing it again?

The [workflow](../../../../.github/workflows/nvda-benchmark.yml) runs four scripted probes. Every case gets a fresh GitHub-hosted Windows Server 2025 desktop with Chrome and Guidepup's NVDA automation build. The [Screen Reader Lab driver](https://github.com/AccessLint/screen-reader-lab/tree/95e7b37b1d2bf37a3f8a48c974cc5e7d1d18f5bb/packages/voiceover-session) sends real keyboard commands and captures NVDA's speech log. A loopback relay supplies a synthetic page and commands. There is no user traffic, model inference or recording of audible output.

| Case            | Commands                         | Expected evidence                                                      |
| --------------- | -------------------------------- | ---------------------------------------------------------------------- |
| Invoice, broken | Tab twice                        | Both buttons announce Preview without a month.                         |
| Invoice, fixed  | Tab twice                        | April and May are distinguishable.                                     |
| Alerts, broken  | Tab, Space, report current focus | The checkbox is checked but the name says off.                         |
| Alerts, fixed   | Tab, Space, report current focus | The checkbox announces the setting and its checked state consistently. |

The invoice page must remain unchanged. Alerts must change exactly once and end on. Each command also checks browser focus. Empty or unrecognized speech is inconclusive and fails the job. Both the driver and a separate Windows process check must verify shutdown. A passing broken case means the probe detected the expected barrier.

## Run and inspect

Push changes to the benchmark files on `codex/nvda-accessibility-benchmark` or re-run an existing Actions run. Manual dispatch is available once the workflow is registered on the default branch. Use only synthetic content. The workflow publishes speech, Chrome focus and application state in the public logs and one JSON artifact per case for 30 days.

Read the job summaries for the command sequence. Each artifact records the case, driver and benchmark revisions, run ID, Chrome version, command receipts, application snapshot and cleanup status. Treat failed cleanup as invalid even if an artifact exists. The probe checks a narrow set of English announcements. Review unexpected phrasing before drawing conclusions about the page.

## Local checks

Use the bench workspace's Playwright dependency with Chromium installed. Set `NVDA_CHECKOUT` to a local checkout of the linked driver revision with its session dependencies installed. Run from the AccessLint repository root.

```sh
node --test bench/at-navigation/live/companion.test.mjs bench/at-navigation/live/nvda/*.test.mjs
```

The local browser checks exercise the fixture and simulate a silent reader. The transport tests skip without `NVDA_CHECKOUT`. Only the Windows workflow measures NVDA speech.

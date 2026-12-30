# @accesslint/cli

[![npm version](https://badgen.net/npm/v/@accesslint/cli)](https://www.npmjs.com/package/@accesslint/cli)

CLI tool for auditing HTML accessibility using [@accesslint/core](https://github.com/AccessLint/accesslint/tree/main/core).

Run `npx -y @accesslint/cli --help` or use the installed `accesslint` binary.

```sh
accesslint init --dry-run
accesslint doctor
accesslint scan dev
accesslint snapshot dev --name checkout
accesslint diff dev --snapshot checkout
accesslint lab init
accesslint lab doctor --reader nvda
accesslint lab connect dev --reader nvda
```

If you already have Chrome or Chromium, run `accesslint scan` directly.
Otherwise, run [`accesslint browser install`](#install-a-browser) once to
download Chrome for Testing. Scans work without an agent or other browser CLI.

Use `--cwd DIR` to choose the project directory, `--format json` for scripts
and `--pretty` for indented JSON. Diagnostics and prompts go to stderr. Exit 0
means success, 1 means findings or an unmet check, and 2 means the command
could not complete. Use `accesslint <command> --help` for the supported options.

`accesslint doctor` checks the local configuration, Git, Chrome and the audit
engine without launching Chrome. Pass `--cdp-port` or `--host` to check a
running browser. A configuration file is optional. Only
`lab doctor` and `lab connect` need the GitHub CLI.

## `scan` — audit

### Sources

```bash
# Audit a local file
npx -y @accesslint/cli scan index.html

# Audit a URL
npx -y @accesslint/cli scan https://example.com

# Pipe HTML via stdin
curl -s https://example.com | npx -y @accesslint/cli scan --stdin

# Audit a named target from accesslint.config.json (see `init` below)
npx -y @accesslint/cli scan dev
```

A non-URL, non-file argument is resolved as a **target name** from `accesslint.config.json`
(the local overlay takes precedence), expanding to that target's `url` and options; explicit
flags override the target's. With **no** argument, the config's `default` target is audited. An
unknown name lists the available targets. To pipe HTML in a project that has a config, pass
`--stdin`.

### Options

```
-f, --format <fmt>    Output format: text, json, sarif (default: text)
--pretty              Pretty-print json/sarif output (default: single line)
--include-aaa         Include AAA-level rules
-d, --disable <ids>   Comma-separated rule IDs to disable
-h, --help            Show help
--version             Show version
```

By default, each scan starts headless Chrome with a temporary profile and
closes it when finished. The CLI never probes port 9222 automatically.
To [use a running browser](#use-a-running-browser), specify its Chrome
DevTools Protocol (CDP) endpoint. Add `--attach` to audit an existing tab.

For agent workflows, use `--format json`. Read `violations` even when the CLI
exits with code 1. Check `ruleCount` and `skippedRules` before reporting a clean
scan. Each finding includes a rule ID, message and selector, with a description,
WCAG criteria and source locations when available.

```
--cdp-port <n>          Use a running browser on this debugging port
--host <host>           Use a running browser on this host (default: 127.0.0.1)
--stdin                 Read HTML from stdin even when a default target is configured
--component-mode        Treat HTML as a fragment and skip page-level rules
-s, --selector <sel>    Wait for a selector and filter findings to matching subtrees (URL only)
--wait-for <s>          Selector or visible text to wait for before auditing (URL only)
--timeout <ms>          Max ms to wait for --wait-for or --selector (default: 10000)
--attach                Audit exactly one matching tab (default CDP port: 9222)
```

### Exit codes

| Code | Meaning          |
| ---- | ---------------- |
| 0    | No violations    |
| 1    | Violations found |
| 2    | Error            |

### Examples

```bash
# Text output with colors
echo '<img src="photo.jpg">' | npx -y @accesslint/cli scan

# JSON output
npx -y @accesslint/cli scan --format json index.html

# SARIF for GitHub code scanning (upload via github/codeql-action/upload-sarif)
npx -y @accesslint/cli scan --format sarif https://localhost:3000 > accesslint.sarif

# Audit a fragment — page-level rules (document-title, html-has-lang) are skipped automatically
echo '<button></button>' | npx -y @accesslint/cli scan

# Disable specific rules
npx -y @accesslint/cli scan -d "landmarks/region,navigable/bypass" index.html
```

## Save and compare snapshots

```sh
accesslint snapshot dev --name checkout --dry-run
accesslint snapshot dev --name checkout
accesslint diff dev --snapshot checkout --format json
accesslint snapshot dev --name checkout --force
```

Both commands take the same sources and audit options as `scan`. Snapshots go
in `./accessibility-snapshots` unless you specify `--snapshot-dir` or a target
`snapshotDir`. A capture requires a complete audit. It records all findings and
exits successfully even when the page has violations. Preview with `--dry-run`.
Only `--force` can replace an existing baseline.

`diff --snapshot` reads a saved baseline. It leaves the file and its history
unchanged, including when findings disappear or `ACCESSLINT_UPDATE=1` is set.
New findings exit 1. An absent or unreadable baseline exits 2. The JSON report
includes `violations`, `fixed` and `preExisting`.

## `diff` — compare a Git revision with working files

```sh
accesslint diff http://localhost:3000/cart --base main --wait-for '#cart-ready' \
  --serve 'npm ci && npm run build && npm run preview -- --host "$HOST" --port "$PORT" --strictPort' \
  --format json
```

Use a project-specific foreground command that builds from its current directory,
binds to the supplied `HOST` and `PORT`, and exits on build failure. The example
assumes an npm project with a Vite preview script. Review the command, both
revisions and their dependencies before running it. It executes twice with your
user permissions and environment. Temporary copies isolate the project files.
The command can still access other files and services. Avoid commands that use an absolute project directory,
shared build outputs or an existing server.

The baseline defaults to `HEAD`. Pass `--base <ref>` for another local revision.
The CLI exports that commit with a temporary index and separately copies the
current files, including untracked files that Git does not ignore. The current
copy reflects the files on disk, including unstaged edits to staged files.
Neither copy includes Git metadata. Recreate dependencies inside each copy.
Symlinks, submodules and unsupported checkout states can prevent comparison.
The original branch, index, stashes, build outputs and browser sessions stay
in place. The comparison uses in-memory snapshots.

Choose a target name, URL or the configured default. The CLI resolves settings
once and uses the path, query and fragment on two distinct local HTTP ports.
It never visits the given origin. Each build gets its own Chrome profile.
Set `--wait-for` or target `waitFor` to a CSS selector identifying the fully
rendered state in both builds. Use `--selector` to narrow the scope. The
`--include-aaa` and `--disable` options apply to both builds. The default
`--timeout` is 60000 ms per preview startup or selector wait.

Exit 0 means no new findings in the compared state. Exit 1 means new findings.
Exit 2 means the comparison was unavailable, including failed previews,
unexpected routes, missing readiness markers, zero rules or skipped checks.
JSON includes the resolved target, baseline and current revision IDs, a digest
of the working files, both observed URLs and engine metadata, new findings in
`violations`, prior findings no longer observed in `fixed`, and a `preExisting`
count. Review selector movement and state differences before claiming a fix.

## Run a screen reader with `lab`

### Set up the shared workflow

```sh
accesslint lab init --dry-run
accesslint lab init
accesslint lab doctor --reader nvda --format json
```

Run `lab init` once in a Git checkout. It creates
`.github/workflows/accesslint-lab.yml` at the Git root. Setup stays local.
It never stages files, publishes a branch, opens a PR or starts a job.

The CLI looks up both revisions at the
[Screen Reader Lab release endpoint](https://app.accesslint.com/api/v1/screen-reader-lab).
If either pin is unavailable, setup writes a draft with `REVIEWED_SHA`.
**Keep the draft local.** Rerun `accesslint lab init` to upgrade an unchanged
draft when both pins are available. For offline setup, `--workflow-sha SHA`
applies one reviewed 40-character commit containing both workflows to both jobs.

Review both pinned revisions and merge the generated file into the default
branch. The CLI checks the shared workflow against the generated template
before connecting. Use `--dry-run` to compare changes. You can ask your
assistant to show the diff and open a draft PR with your approval.

`lab doctor` checks the published release, local workflow, GitHub CLI,
login, repository write access and default branch workflow. It never opens
a tunnel or dispatches Actions. Use the JSON `ready` and `checks` fields
to identify missing prerequisites.

| `--reader`            | Hosted environment  | Supported target                        |
| --------------------- | ------------------- | --------------------------------------- |
| `voiceover` (default) | macOS with Safari   | Local app or approved public HTTPS page |
| `nvda`                | Windows with Chrome | Local app                               |

### Start a session

Running a tunnel requires [GitHub CLI](https://cli.github.com/) (`gh`) on your PATH.
Install it with `brew install gh` on macOS or
`winget install --id GitHub.cli --source winget` on Windows. For Linux, follow
the [installation guide](https://github.com/cli/cli/blob/trunk/docs/install_linux.md).
Run `gh auth login`, then check `gh auth status --active --hostname github.com`.

Your GitHub account needs write access to the repository and permission to
run Actions. The default repository comes from `gh repo view`. Use
`--repo OWNER/REPO` or `-R OWNER/REPO` to select another repository. If GitHub returns 404,
check that the matching workflow is on that repository’s default branch
and that your account can read it.

Run the tunnel in the foreground in a dedicated terminal. Keep that terminal
open until the session closes. Press Ctrl+C to stop early.

For an approved public website, run `accesslint lab connect HTTPS_PAGE` and
use that exact URL with VoiceOver. This mode keeps the CLI connected without
opening a local port for the worker. For a local app, follow the steps below.

After you confirm one launch in chat, the CLI uses your local GitHub credentials
to send the reader and request ID to the shared workflow. Only the selected job runs. It reports your GitHub login,
repository metadata, revision and run ID to AccessLint. AccessLint verifies the
GitHub job identity before releasing the target. The repository owner may incur
Actions charges. Close in chat for verified cleanup. Ctrl+C stops sharing and
requests cancellation if the worker has yet to claim the session.
Check Actions after an interrupted launch before trying again.

### Share a development server

**This grants access to every GET route on the selected port.** The page, source
modules, JSON responses and other data can pass through AccessLint to the selected
repository’s GitHub Actions runner. Use a dedicated test server with harmless
test data. Check that it serves no secrets, private records or privileged routes,
including through proxy rules or GET requests that change application state.

Start the app on `127.0.0.1`, then run the CLI in another terminal. The default
uses VoiceOver in Safari. For NVDA in Chrome, choose `--reader nvda`. Pass a named target, the default target with no argument, or a loopback URL.

```sh
accesslint lab connect dev --reader nvda
accesslint lab connect http://localhost:5173/demo --reader nvda --repo OWNER/REPO
```

1. Confirm sharing the entire port. The URL path selects the starting page and defaults
   to `/`. Supply a path without credentials, tokens, personal data or a fragment.
   `--allow-all-get-routes` skips the prompt and still runs in the foreground.
   Use it only with explicit approval for this port, exposure and repository.
2. Open the printed loopback link on the same machine within three minutes. Sign
   in to AccessLint and authorize only the selected reader’s tunnel scope,
   `nvda:tunnel` or `voiceover:tunnel`. The CLI uses PKCE,
   requests no refresh token and holds credentials in memory. Never send anyone
   the login link or callback.
3. Keep both the app and CLI running. Once connected, provide only the
   `accesslint://tunnel/<uuid>` reference as `url` to `nvda_workers_list` and
   `nvda_session_open` for NVDA. For VoiceOver, use `voiceover_workers_list`
   and `voiceover_session_open` with `target` set to `cloud`. Opening a session
   requires a separate connector grant for that reader and your confirmation
   of the repository and any GitHub Actions charges.
4. The reference is for one session and expires within 15 minutes. Use Ctrl+C
   to disconnect early. Close the tunnel before replacing the server on this
   port. A new session needs a new reference.

The relay issues HTTP GET requests to that exact loopback port. It supports
same-origin app pages, JavaScript modules, CSS, JSON, common images and web
fonts. It omits cookies and credentials, blocks redirects, hidden paths
(except `.vite`) and Vite filesystem access, and excludes writes, WebSockets
and hot module replacement. Keep the preview stable during the interaction.
Limits are 2 MiB per response, 32 MiB total, 512 requests, four simultaneous
requests and five seconds per local response.

Use a project-local Vite installation or a built preview. A Vite installation
outside the app may emit `/@fs/` imports, which the relay blocks.

## `init` — scaffold config

```bash
npx -y @accesslint/cli init        # interactive, framework-aware defaults
npx -y @accesslint/cli init --yes  # accept the defaults (CI / non-interactive)
```

Writes `accesslint.config.json` with named audit **targets**, plus a gitignored
`accesslint.config.local.json` overlay for prod/staging. Defaults are inferred from your
`package.json`: the framework sets the dev port (an explicit `-p`/`--port` in the `dev` script
wins). No port scanning. A Storybook target is **not** added by default — pass `--storybook`
(or opt in at the prompt when Storybook is detected); its URL is pre-filled when found.

```jsonc
// accesslint.config.json
{
  "default": "dev",
  "targets": {
    "dev": { "url": "http://localhost:5173" },
    "storybook": { "url": "http://localhost:6006" },
  },
}
```

Each target carries the same options as `scan` flags (`url`, `selector`, `waitFor`,
`includeAAA`, `disable`, `snapshotDir`), so a target is a fully-specified audit context.

```
-y, --yes               Accept framework-aware defaults without prompting
--dev-url <url>         Override the inferred dev URL
--storybook             Add a Storybook target
--skip-storybook        Do not add a Storybook target
--prod-url <url>        Prod/staging URL (written to the gitignored overlay)
--default <name>        Name of the default target (default: dev)
--force                 Overwrite an existing accesslint.config.json
--dry-run               Preview the configuration without writing files
--cwd <dir>             Project directory (default: current directory)
```

## Install a browser

AccessLint ships without a browser binary. For local scans, it checks
`CHROME_PATH` first, then the system installation of Chrome or Chromium,
then cached Chrome for Testing builds for your platform. If you set
`CHROME_PATH`, it must point to an executable file. Fix or unset an invalid
path before scanning.

```sh
accesslint browser install
accesslint scan https://example.com
```

`browser install` reuses the newest usable cached build for your platform
without checking for updates. With an empty cache it downloads the current
stable Chrome for Testing build into `~/.cache/accesslint-chrome`. Set
`ACCESSLINT_CHROME_CACHE_DIR` to change the cache location. The command
leaves Chrome closed. Use `--format json` to read `ok`, `buildId`,
`executablePath` and `cached`. AccessLint does not pin a browser version.
For repeatable scans, set `CHROME_PATH` to a specific build's executable.

Scans only download a missing browser if you opt in with
`ACCESSLINT_CHROME_DOWNLOAD=1`.

## Use a running browser

If your browser or automation tool exposes a CDP HTTP endpoint on port 9223,
choose the command that matches the state you need.

```sh
accesslint scan https://example.com/cart --cdp-port 9223
accesslint scan https://example.com/cart --cdp-port 9223 --attach
```

The first command opens a fresh tab and closes it after the audit. The second
audits the page in place and leaves the tab open. It requires exactly one tab
matching the full URL. Both commands leave the browser running.

Set `ACCESSLINT_CDP_PORT` to reuse an endpoint across scans. An explicit
`--cdp-port` wins. With `--host` or `--attach` and no configured port, the CLI
uses port 9222. The host defaults to `127.0.0.1`. If the requested endpoint is
unreachable, the scan fails.

## Deprecated commands and flags

These forms still work. Warnings go to stderr so scripts can parse stdout.

| Previous usage                                 | Preferred usage                                             |
| ---------------------------------------------- | ----------------------------------------------------------- |
| `tunnel init --reader nvda`                    | `lab init` creates one file for both readers                |
| `tunnel --port 5173 --path /demo`              | `lab connect http://localhost:5173/demo`                    |
| `tunnel --url HTTPS_PAGE`                      | `lab connect HTTPS_PAGE`                                    |
| `--repository OWNER/REPO`                      | `--repo OWNER/REPO` or `-R OWNER/REPO`                      |
| `scan --snapshot NAME`                         | `snapshot --name NAME` to save, then `diff --snapshot NAME` |
| `scan --snapshot NAME --update-snapshot`       | `snapshot --name NAME --force`                              |
| `scan --port N` or `scan -p N`                 | `scan --cdp-port N`                                         |
| `--wait-timeout MS`                            | `--timeout MS`                                              |
| `browser ensure` or `accesslint-chrome ensure` | Run `accesslint scan` directly                              |
| `browser ensure --download`                    | Run `accesslint browser install` once                       |
| `browser stop` or `accesslint-chrome stop`     | Omit this step for standalone scans                         |

If a script still starts a persistent browser with `ensure`, pass the returned
`port` to `scan --cdp-port PORT` even when it is 9222. Keep `stop` for managed
instances the script launched. The deprecated browser commands still default
to JSON output.

Legacy `scan --snapshot` still creates missing baselines, records fixes and
honors `ACCESSLINT_UPDATE=1`. The command aliases use the shared workflow.
Repositories using separate workflow files need to review and merge the new caller.

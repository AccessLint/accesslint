# @accesslint/chrome

This package provides the [AccessLint CLI](https://github.com/AccessLint/accesslint/tree/main/cli)
with browser discovery and lifecycle helpers. The [library API](#library-api)
remains supported. The `accesslint-chrome` executable is deprecated.

For a standalone audit, run the AccessLint CLI directly.

```sh
npx -y @accesslint/cli scan https://example.com
```

Check `accesslint --help` for the `browser` command. CLI 1.0.0 uses
`scan --port PORT` and can leave a detached browser running. With that
version, keep using the [legacy commands](#deprecated-browser-commands)
to download Chrome or clean up detached sessions.

## Scans with a CLI that supports `browser install`

The CLI launches headless Chrome with a temporary profile and cleans it up
after the audit. It checks `CHROME_PATH`, then system Chrome or Chromium,
then the local Chrome for Testing cache. An invalid `CHROME_PATH` stops the
scan. Fix it or unset it to use automatic discovery.

If Chrome is missing, install Chrome for Testing once. This command reuses
the newest usable cached build for the platform. If there is none, it
downloads the current stable build without launching it. To select a
specific version for scans, point `CHROME_PATH` at its executable.
Use `--format json` to read `ok`, `buildId`, `executablePath` and `cached`.

```sh
npx -y @accesslint/cli browser install
```

### Reuse a browser

To inspect a page after interacting with it, start a browser that exposes the
Chrome DevTools Protocol (CDP) HTTP discovery API. Pass its port and the exact
URL of the open tab.

```sh
npx -y @accesslint/cli scan https://example.com/cart --cdp-port 9223 --attach
```

`--attach` requires exactly one matching tab and leaves it open. Omit
`--attach` to open a fresh tab in the selected browser and close it after
the scan. The browser stays running in either case.

Scans only connect to a running browser when you specify `--cdp-port`,
`ACCESSLINT_CDP_PORT`, `--host` or `--attach`. An explicit `--cdp-port` overrides
`ACCESSLINT_CDP_PORT`. With `--host` or `--attach` alone, the port defaults to 9222. If the
requested endpoint is unavailable, the scan fails.

## Deprecated browser commands

`accesslint-chrome ensure` and `accesslint-chrome stop` still work and warn
on stderr. Once your CLI supports `browser install`, remove both steps for
standalone scans. Replace `ensure --download` with a one-time
`accesslint browser install` if needed.

If your script still uses `ensure`, read the actual `port` from its JSON
output. Pass it to `scan --cdp-port PORT` (`scan --port PORT` in CLI 1.0.0)
even when it is 9222. Use `stop` to clean up detached instances the script
launched. The standalone `accesslint-chrome` binary accepts `--port`.

```bash
# Get-or-launch a driveable Chrome; prints its endpoint as JSON.
npx @accesslint/chrome ensure
# → {"ok":true,"mode":"launched","host":"127.0.0.1","port":9222,"pid":1234,"managed":true,...}

# Idempotent: a second ensure attaches to the running one.
npx @accesslint/chrome ensure        # → {"mode":"attached",...}

# Tear it down.
npx @accesslint/chrome stop --all
```

### Commands

| Command  | What it does                                                              |
| -------- | ------------------------------------------------------------------------- |
| `ensure` | Attach to a driveable Chrome on the port, or launch a detached one.       |
| `stop`   | Kill a managed instance (`--port`) or all of them (`--all`) and clean up. |

### Options

```
--port <n>       CDP port to attach to / launch on (default 9222)
    --headed     Launch a visible Chrome instead of headless (ensure)
    --download   Download a managed Chrome for Testing if none is installed (ensure)
    --all        Stop every managed instance (stop)
```

If another process uses the default port without serving `/json/version`,
an unpinned `ensure` can select a different port. If you requested that port
explicitly, `ensure` fails. Free the port or pass a different one.

## Environment

```
ACCESSLINT_CDP_PORT          Use a running browser on this debugging port for scans
CHROME_PATH                  Path to a Chrome or Chromium executable
ACCESSLINT_CHROME_DOWNLOAD   Set to 1 or true to let scans download a missing browser
ACCESSLINT_CHROME_CACHE_DIR  Chrome for Testing cache (default ~/.cache/accesslint-chrome)
```

## Library API

`resolveChromePath(false)` checks local executables without downloading.
`installChrome()` provisions Chrome for Testing in the cache.
`launchTemporary()` returns `host`, `port` and a `close()` function for a
single browser with its own profile. Call `close()` in a `finally` block.

For sessions that must outlive the launcher, `ensure()` attaches to an
existing browser or starts a detached instance. The latter records its
process ID and profile in a state file so `stop()` can clean them up later.

```ts
import { ensure, stop } from "@accesslint/chrome";

const chrome = await ensure({ port: 9222 }); // { mode, host, port, pid, managed, ... }
// … run an audit against chrome.host:chrome.port …
await stop({ port: chrome.port });
```

## License

MIT

import { spawnSync } from "node:child_process";
import {
  constants,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { pathToFileURL } from "node:url";

const [input, output] = process.argv.slice(2);
if (!input || !output?.endsWith(".png")) {
  console.error("Usage: node core/scripts/firefox-screenshot.mjs fixture.html output.png");
  process.exit(1);
}

const fixture = realpathSync(input);
if (!statSync(fixture).isFile()) throw new Error("Expected a local HTML file");
if (statSync(output, { throwIfNoEntry: false }))
  throw new Error(`Output already exists: ${output}`);

const directory = mkdtempSync(join(tmpdir(), "accesslint-firefox-"));
const profile = join(directory, "profile");
const screenshot = join(directory, "result.png");
const mac = process.platform === "darwin";

try {
  mkdirSync(profile);
  const launcher = mac ? "/usr/bin/open" : "firefox";
  const args = [
    ...(mac ? ["-n", "-g", "-W", "-a", "Firefox", "--args"] : []),
    "-no-remote",
    "-headless",
    "-profile",
    profile,
    "-window-size",
    "1720,800",
    "-screenshot",
    screenshot,
    pathToFileURL(fixture).href,
  ];
  const result = spawnSync(launcher, args, { stdio: "inherit", timeout: 15_000 });

  if (mac && result.error?.code === "ETIMEDOUT") {
    const pattern = `/Contents/MacOS/firefox .* -profile .*/${basename(directory)}/profile `;
    const match = spawnSync("/usr/bin/pgrep", ["-f", pattern], { encoding: "utf8" });
    if (match.status === 0 && /^\d+$/.test(match.stdout.trim())) {
      process.kill(Number(match.stdout), "SIGTERM");
    }
    throw new Error("Firefox timed out after 15 seconds");
  }
  if (result.error) throw result.error;
  if (result.status !== 0 || !statSync(screenshot, { throwIfNoEntry: false })?.size) {
    throw new Error("Firefox exited without producing a screenshot");
  }
  copyFileSync(screenshot, output, constants.COPYFILE_EXCL);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

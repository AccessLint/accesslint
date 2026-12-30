import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, sep } from "node:path";

function git(cwd: string, args: string[], index?: string) {
  return execFileSync(
    "git",
    [
      "--no-optional-locks",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "core.splitIndex=false",
      ...args,
    ],
    {
      cwd,
      env: index ? { ...process.env, GIT_INDEX_FILE: index } : process.env,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    },
  );
}

function copyWorkingFiles(root: string, destination: string) {
  const entries = git(root, ["ls-files", "-tz", "--cached", "--others", "--exclude-standard"]);
  const hash = createHash("sha256");
  for (const entry of entries.split("\0").filter(Boolean).sort()) {
    const name = entry.slice(2);
    if (!["H", "?"].includes(entry[0])) throw new Error(`Cannot snapshot Git entry ${entry}`);
    const source = join(root, name);
    const info = lstatSync(source, { throwIfNoEntry: false });
    if (!info && entry.startsWith("H ")) continue;
    if (!info?.isFile() || relative(source, realpathSync.native(source)) !== "") {
      throw new Error(`Cannot snapshot non-regular file or symlink: ${name}`);
    }
    const file = join(destination, name);
    mkdirSync(dirname(file), { recursive: true });
    const bytes = readFileSync(source);
    writeFileSync(file, bytes, { mode: info.mode, flag: "wx" });
    hash.update(JSON.stringify([name, info.mode, bytes.length])).update(bytes);
  }
  return hash.digest("hex");
}

function outsideRoot(path: string) {
  return isAbsolute(path) || path === ".." || path.startsWith(".." + sep);
}

export function prepareSources(cwd: string, base: string, temporary: string) {
  const root = realpathSync.native(git(cwd, ["rev-parse", "--show-toplevel"]).trimEnd());
  const subdir = relative(root, realpathSync.native(cwd));
  const scratch = realpathSync.native(temporary);
  if (!outsideRoot(relative(root, scratch)) || outsideRoot(subdir)) {
    throw new Error("Comparison must use a temporary directory outside the repository");
  }
  const resolve = (ref: string) =>
    git(root, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`]).trim();
  const revision = resolve(base);
  const head = resolve("HEAD");
  const baseline = join(scratch, "baseline");
  const current = join(scratch, "current");
  const index = join(scratch, "index");
  git(root, ["read-tree", revision], index);
  const modes = git(root, ["ls-files", "--stage", "-z"], index).split("\0");
  if (modes.some((file) => file && !file.startsWith("100"))) {
    throw new Error("Cannot snapshot a baseline with symlinks or submodules");
  }
  const prefix = baseline.split(sep).join("/") + "/";
  git(
    root,
    ["checkout-index", "--ignore-skip-worktree-bits", "--all", `--prefix=${prefix}`],
    index,
  );
  const digest = copyWorkingFiles(root, current);
  if (resolve("HEAD") !== head) throw new Error("HEAD changed during comparison setup");
  return {
    baseline: { cwd: join(baseline, subdir), revision },
    current: { cwd: join(current, subdir), revision: head, digest },
  };
}

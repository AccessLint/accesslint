import { lstatSync, readFileSync } from "node:fs";
import { defineCommand, type ParsedArgs } from "citty";
import { cdpArgs, cdpPort, deprecated, outputArgs, printResult } from "./options.js";
import { resolveInput } from "./input.js";
import { isHTMLFragment } from "./html-util.js";
import { format } from "./format.js";
import { runLiveAudit, type RunLiveAuditOutcome } from "./cdp.js";
import {
  evaluateSnapshot,
  isUpdateMode,
  refusedHealLines,
  resolveSnapshotPath,
  diffSnapshots,
  loadSnapshot,
} from "@accesslint/matchers-internal/snapshot";
import type { SnapshotResult } from "@accesslint/matchers-internal/snapshot";
import { withInterrupt } from "./interrupt.js";
import { loadConfig, selectTarget } from "./config.js";

export const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

function isURL(source: string): boolean {
  return /^https?:\/\//i.test(source);
}

type Observation = Extract<RunLiveAuditOutcome, { ok: true }>;

export function selectEvidence(observation: Observation, items: Observation["snapshotViolations"]) {
  const selected = new Set(items);
  const findings = observation.result.violations.filter((_, i) =>
    selected.has(observation.snapshotViolations[i]),
  );
  if (findings.length !== items.length) throw new Error("Could not match findings to the audit");
  return findings;
}

export function requireComplete({
  ruleCount,
  skippedRules,
}: Pick<Observation["result"], "ruleCount" | "skippedRules">) {
  if (!(ruleCount > 0) || skippedRules.length) {
    throw new Error(
      `Incomplete audit (${ruleCount} rules, skipped ${skippedRules.map((r) => r.ruleId).join(", ") || "none"})`,
    );
  }
}

export const auditArgs = {
  ...outputArgs,
  source: {
    type: "positional",
    required: false,
    description: "Target name, URL, HTML file, or stdin",
  },
  ...cdpArgs,
  "include-aaa": {
    type: "boolean",
    description: "Include AAA-level rules",
    default: false,
  },
  disable: {
    type: "string",
    alias: "d",
    description: "Comma-separated rule IDs to disable",
  },

  "wait-for": {
    type: "string",
    description: "Selector or visible text to wait for before auditing (URL only)",
  },
  timeout: {
    type: "string",
    description: "Max ms to wait for --wait-for / --selector (default: 10000)",
  },
  selector: {
    type: "string",
    alias: "s",
    description: "CSS selector to scope the audit to; auto-waits for the element (URL only)",
  },
  attach: {
    type: "boolean",
    description: "Reuse exactly one tab matching the URL (default port 9222)",
    default: false,
  },
  stdin: {
    type: "boolean",
    description: "Read HTML from stdin instead of resolving a config target",
    default: false,
  },
  "component-mode": {
    type: "boolean",
    description:
      "Treat HTML input as a component fragment (skip page-level rules); auto-detected when omitted",
    default: false,
  },

  "snapshot-dir": {
    type: "string",
    description: "Directory for snapshot files (default: ./accessibility-snapshots)",
  },
} as const;

type Mode =
  | { type: "scan" }
  | { type: "capture"; name: string; force: boolean; dryRun: boolean }
  | { type: "compare"; name: string }
  | { type: "legacy"; name: string; update: boolean };

export const scanCommand = defineCommand({
  meta: { name: "scan", description: "Audit a target, URL, HTML file or stdin" },
  args: {
    ...auditArgs,
    format: { ...outputArgs.format, description: "Output format (text, json or sarif)" },
    snapshot: { type: "string", description: "Deprecated. Use snapshot --name or diff --snapshot" },
    "update-snapshot": {
      type: "boolean",
      description: "Deprecated. Use snapshot --name NAME --force",
    },
  },
  async run({ args }) {
    if (args.snapshot !== undefined) {
      deprecated(
        "scan --snapshot",
        args["update-snapshot"] || isUpdateMode()
          ? "snapshot --name NAME --force"
          : "snapshot --name NAME to capture and diff --snapshot NAME to compare",
      );
      return runAudit(args, {
        type: "legacy",
        name: args.snapshot,
        update: args["update-snapshot"] || isUpdateMode(),
      });
    }
    if (args["update-snapshot"]) throw new Error("Use accesslint snapshot --name NAME --force");
    return runAudit(args, { type: "scan" });
  },
});

export const snapshotCommand = defineCommand({
  meta: { name: "snapshot", description: "Save an accessibility baseline for diff --snapshot" },
  args: {
    ...auditArgs,
    name: { type: "string", required: true, description: "Baseline name" },
    force: { type: "boolean", description: "Replace an existing baseline" },
    "dry-run": { type: "boolean", description: "Audit without saving the baseline" },
  },
  run({ args }) {
    return runAudit(args, {
      type: "capture",
      name: args.name,
      force: args.force,
      dryRun: args["dry-run"],
    });
  },
});

export async function runAudit(args: ParsedArgs<typeof auditArgs>, mode: Mode) {
  if (args.stdin && args.source !== undefined) throw new Error("Choose a source or --stdin");
  if (
    args.timeout !== undefined &&
    (!Number.isSafeInteger(Number(args.timeout)) || Number(args.timeout) <= 0)
  )
    throw new Error("--timeout must be a positive integer");
  const config = await loadConfig(process.cwd());
  const target = args.stdin ? null : selectTarget(config, args.source);
  if (target) {
    console.error(`accesslint: target "${target.name}" → ${target.url}`);
  }

  const source = target ? target.url : args.stdin ? undefined : args.source;
  const includeAAA = Boolean(args["include-aaa"] || target?.includeAAA);
  const disabledRules =
    (args.disable ? args.disable.split(",").map((s: string) => s.trim()) : undefined) ??
    target?.disable;
  const selector = args.selector ?? target?.selector;
  const waitFor = args["wait-for"] ?? target?.waitFor;
  const snapshotDir = args["snapshot-dir"] ?? target?.snapshotDir;

  const path = mode.type === "scan" ? undefined : resolveSnapshotPath(mode.name, snapshotDir);
  if (mode.type === "capture") {
    const info = lstatSync(path!, { throwIfNoEntry: false });
    if (info && (!info.isFile() || info.nlink !== 1))
      throw new Error(
        "Expected a regular baseline file. Refusing to overwrite a link or directory.",
      );
    if (info && !mode.force && !mode.dryRun)
      throw new Error(`Snapshot "${mode.name}" already exists. Use --force to replace it.`);
  }
  const baseline = mode.type === "compare" ? loadSnapshot(path!) : null;
  if (mode.type === "compare" && !baseline)
    throw new Error(
      `Missing or invalid snapshot "${mode.name}". Run accesslint snapshot --name ${mode.name} to create it.`,
    );

  // A URL navigates Chrome; anything else (file/stdin) is loaded into a blank tab as content.
  const isUrl = Boolean(source && isURL(source));
  const html = isUrl ? undefined : await resolveInput(source);
  const componentMode = isUrl ? undefined : args["component-mode"] ? true : isHTMLFragment(html!);

  const outcome = await withInterrupt((signal) =>
    runLiveAudit({
      signal,
      url: isUrl ? source : undefined,
      html,
      host: args.host,
      port: cdpPort(args["cdp-port"]),
      attachExisting: args.attach,
      waitFor,
      waitTimeoutMs: args.timeout ? Number(args.timeout) : undefined,
      selector,
      coreOptions: {
        includeAAA,
        disabledRules,
        componentMode,
      },
    }),
  );

  if (!outcome.ok) throw new Error(outcome.error);
  if (mode.type === "scan") {
    console.log(format(outcome.result, args.format, args.pretty, version));
    process.exitCode = outcome.result.violations.length ? 1 : 0;
    return;
  }
  requireComplete(outcome.result);
  const { name } = mode;
  const current = outcome.snapshotViolations;
  if (mode.type === "capture") {
    if (!mode.dryRun)
      evaluateSnapshot(current, path!, { name, update: mode.force, createOnly: !mode.force });
    printResult(
      args,
      { name, path, violationCount: current.length, written: !mode.dryRun },
      `${mode.dryRun ? "Would save" : "Saved"} ${current.length} violations to ${path}`,
    );
    return;
  }
  const comparison = baseline && diffSnapshots(current, baseline);
  const snap = comparison
    ? { ...comparison, pass: !comparison.newViolations.length, created: false, updated: false }
    : evaluateSnapshot(current, path!, { name, update: mode.type === "legacy" && mode.update });
  if (args.format === "text") {
    console.log(formatSnapshotResult(snap, name, mode.type === "legacy"));
  } else {
    const report = {
      ...outcome.result,
      violations: selectEvidence(outcome, snap.newViolations),
      fixed: snap.fixedViolations,
      preExisting: current.length - snap.newViolations.length,
    };
    console.log(format(report, args.format, args.pretty, version));
  }
  process.exitCode = snap.pass ? 0 : 1;
}

function formatSnapshotResult(snap: SnapshotResult, name: string, legacy: boolean): string {
  if (!snap.pass) {
    const lines = [
      `Expected no new violations beyond snapshot "${name}", but found ${snap.newViolations.length} new:`,
    ];
    const updateHint = legacy
      ? "re-run with --update-snapshot or ACCESSLINT_UPDATE=1"
      : `review and run accesslint snapshot --name ${name} --force`;
    for (const v of snap.newViolations) {
      lines.push(`  ${v.ruleId}: ${v.selector}`);
      const refused = snap.refused.find((r) => r.current.selector === v.selector);
      if (refused) {
        lines.push(...refusedHealLines(refused, { updateHint }));
        continue;
      }
      const hint = snap.likelyMoved.find((lm) => lm.current.selector === v.selector);
      if (hint) {
        lines.push(`    likely moved from: ${hint.candidate.selector}`);
        lines.push(`    matched on: ${hint.sharedSignals.join(", ")}`);
        lines.push(`    if same: ${updateHint}`);
        lines.push(`    if new: add a data-testid to disambiguate`);
      }
    }
    return lines.join("\n");
  }

  if (snap.created) {
    return `Snapshot "${name}" created. Future runs fail only on new violations.`;
  }

  if (snap.updated) {
    const reasons: string[] = [];
    if (snap.fixedViolations.length > 0) reasons.push(`${snap.fixedViolations.length} fixed`);
    if (snap.healed.length > 0) reasons.push(`${snap.healed.length} healed`);
    if (snap.refreshed.length > 0) reasons.push(`${snap.refreshed.length} refreshed`);
    const verb =
      snap.fixedViolations.length > 0
        ? "ratcheted"
        : snap.healed.length > 0
          ? "updated"
          : "refreshed";
    const lines = [`Snapshot "${name}" ${verb} (${reasons.join(", ")}).`];
    for (const h of snap.healed) {
      lines.push(`  healed ${h.ruleId} via ${h.tier}: ${h.oldSelector} -> ${h.newSelector}`);
    }
    return lines.join("\n");
  }

  if (!legacy && snap.fixedViolations.length)
    return `No new violations. ${snap.fixedViolations.length} fixed since "${name}".`;
  return `Matches snapshot "${name}".`;
}

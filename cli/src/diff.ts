import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineCommand } from "citty";
import { diffSnapshots } from "@accesslint/matchers-internal/snapshot";
import { runLiveAudit, type RunLiveAuditOutcome } from "./cdp.js";
import { loadConfig, selectTarget } from "./config.js";
import { prepareSources } from "./diff-sources.js";
import { withInterrupt } from "./interrupt.js";
import { withPreview } from "./preview.js";
import { auditArgs, runAudit, requireComplete, selectEvidence } from "./audit.js";

type Observation = Extract<RunLiveAuditOutcome, { ok: true }>;

interface Comparison {
  cwd: string;
  base: string;
  serve: string;
  url: string;
  selector?: string;
  waitFor: string;
  waitTimeoutMs: number;
  includeAAA: boolean;
  disabledRules?: string[];
}

function metadata(source: { revision: string; digest?: string }, observation: Observation) {
  const { violations, ...audit } = observation.result;
  return {
    revision: source.revision,
    digest: source.digest,
    ...audit,
    violationCount: violations.length,
  };
}

export async function compareBuilds(options: Comparison, signal: AbortSignal) {
  const { cwd, base, serve, ...target } = options;
  const url = new URL(target.url);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Provide a target or an HTTP(S) URL without credentials");
  }
  if (!serve?.trim() || !target.waitFor?.trim()) {
    throw new Error("Provide --serve and a readiness selector with --wait-for or target.waitFor");
  }
  if (!Number.isSafeInteger(target.waitTimeoutMs) || target.waitTimeoutMs <= 0) {
    throw new Error("--timeout must be a positive integer");
  }
  const temporary = await mkdtemp(join(tmpdir(), "accesslint-diff-"));
  try {
    const sources = prepareSources(cwd, base, temporary);
    async function observe(side: keyof typeof sources, previousPort?: number) {
      try {
        return await withPreview(
          sources[side],
          serve,
          target.waitTimeoutMs,
          signal,
          previousPort,
          async (origin) => {
            const outcome = await runLiveAudit({
              signal,
              isolated: true,
              url: origin + url.pathname + url.search + url.hash,
              selector: target.selector,
              waitFor: target.waitFor,
              waitTimeoutMs: target.waitTimeoutMs,
              coreOptions: { includeAAA: target.includeAAA, disabledRules: target.disabledRules },
            });
            if (!outcome.ok) throw new Error(outcome.error);
            requireComplete(outcome.result);
            return outcome;
          },
        );
      } catch (error) {
        throw new Error(`${side} (${sources[side].revision}): ${(error as Error).message}`);
      }
    }
    const before = await observe("baseline");
    const after = await observe("current", Number(new URL(before.result.url).port));
    if (
      before.result.ruleCount !== after.result.ruleCount ||
      before.result.testEngine.version !== after.result.testEngine.version ||
      JSON.stringify(before.result.testEnvironment) !== JSON.stringify(after.result.testEnvironment)
    ) {
      throw new Error("Audit engine, rule count or browser environment changed between builds");
    }
    const diff = diffSnapshots(after.snapshotViolations, before.snapshotViolations);
    return {
      target,
      baseline: metadata(sources.baseline, before),
      current: metadata(sources.current, after),
      violations: selectEvidence(after, diff.newViolations),
      fixed: selectEvidence(before, diff.fixedViolations),
      preExisting: diff.raw.matched.length + diff.raw.healed.length,
      healed: diff.healed,
      likelyMoved: diff.likelyMoved,
      refused: diff.refused,
    };
  } finally {
    await rm(temporary, { recursive: true, force: true, maxRetries: 3 });
  }
}

function formatDiff(report: Awaited<ReturnType<typeof compareBuilds>>) {
  return [
    `Baseline ${report.baseline.revision}  ${report.baseline.url}`,
    `Working files ${report.current.digest} on ${report.current.revision}  ${report.current.url}`,
    `${report.violations.length} new, ${report.fixed.length} fixed, ${report.preExisting} pre-existing (${report.current.ruleCount} rules)`,
    ...report.violations.map((v) => `+ ${v.ruleId} ${v.selector}  ${v.message}`),
    ...report.fixed.map((v) => `- ${v.ruleId} ${v.selector}  ${v.message}`),
  ].join("\n");
}

export const diffCommand = defineCommand({
  meta: {
    name: "diff",
    description: "Compare with a saved snapshot or a Git revision",
  },
  args: {
    ...auditArgs,
    timeout: {
      type: "string",
      description: "Milliseconds per preview or selector wait (Git 60000, snapshot 10000)",
    },
    snapshot: { type: "string", description: "Compare with a saved baseline without updating it" },
    base: {
      type: "string",
      description: "Git revision for the baseline (default HEAD with --serve)",
    },
    serve: {
      type: "string",
      description: "Trusted foreground command to build and serve on $HOST:$PORT",
    },
  },
  async run({ args }) {
    try {
      if (!["text", "json"].includes(args.format)) throw new Error("Use --format text or json");
      if (args.snapshot !== undefined) {
        if (args.base !== undefined || args.serve !== undefined)
          throw new Error("Choose --snapshot or a Git comparison with --base and --serve");
        return await runAudit(args, { type: "compare", name: args.snapshot });
      }
      if (
        args.stdin ||
        args["component-mode"] ||
        args.attach ||
        args.host ||
        args["cdp-port"] ||
        args["snapshot-dir"]
      )
        throw new Error(
          "Git comparisons use isolated previews. Use --snapshot for single-page audit options.",
        );
      const cwd = process.cwd();
      const target = selectTarget(await loadConfig(cwd), args.source);
      const url = target?.url ?? args.source;
      if (!url) throw new Error("Provide a target or URL");
      const report = await withInterrupt((signal) =>
        compareBuilds(
          {
            cwd,
            url,
            base: args.base ?? "HEAD",
            serve: args.serve ?? "",
            selector: args.selector ?? target?.selector,
            waitFor: args["wait-for"] ?? target?.waitFor ?? "",
            waitTimeoutMs: Number(args.timeout ?? 60000),
            includeAAA: Boolean(args["include-aaa"] || target?.includeAAA),
            disabledRules: args.disable?.split(",").map((s) => s.trim()) ?? target?.disable,
          },
          signal,
        ),
      );
      console.log(
        args.format === "json"
          ? JSON.stringify(report, null, args.pretty ? 2 : 0)
          : formatDiff(report),
      );
      process.exitCode = report.violations.length ? 1 : 0;
    } catch (error) {
      console.error(`Comparison unavailable: ${(error as Error).message}`);
      process.exitCode = 2;
    }
  },
});

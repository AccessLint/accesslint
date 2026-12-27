import type { AuditTiming } from "../measure-audit.js";
import type { asyncProtocol } from "./performance.js";

export interface BenchmarkVersions {
  axe: string;
  accesslint: string;
  playwright: string;
  chromium: string;
  node: string;
  bun?: string;
  ubuntu?: string;
}

export interface BundleSize {
  bytes: number;
  gzipBytes: number;
}

export interface Finding {
  ruleId: string;
  elementId: number | null;
  visible: boolean | null;
  target: (string | string[])[];
  html: string;
  message: string;
  context?: string;
  impact: string | null;
}

export interface AuditEvidence {
  url: string;
  axeFirst: boolean;
  axeViolations: Finding[];
  axeIncomplete: Finding[];
  alViolations: Finding[];
  alSkippedRules: { ruleId: string; error: string }[];
}

/** Per-site raw result — one line of JSONL output */
export interface SiteResult {
  versions?: BenchmarkVersions;
  asyncProtocol?: typeof asyncProtocol;
  bundles?: { axe: BundleSize; al: BundleSize };
  axeIframes?: boolean;
  evidenceEnabled?: boolean;
  unresolvedNodes?: { axe: number; accesslint: number };
  origin: string;
  rank: number;
  status: "ok" | "error";
  error?: string;
  auditAttempts?: number;
  domElementCount: number;
  frameCount?: number;
  axeFirst?: boolean;
  axeTiming?: AuditTiming;
  alTiming?: AuditTiming;
  axeTimeMs: number;
  alTimeMs: number;
  axeStatus: "ok" | "error";
  alStatus: "ok" | "error";
  axeError: string | null;
  alError: string | null;
  axeViolationCount: number;
  alViolationCount: number;
  ruleCounts?: {
    axe: Record<string, number>;
    accesslint: Record<string, number>;
  };
  /** WCAG criteria found by axe-core, e.g. ["1.1.1", "4.1.2"] */
  axeWcagCriteria: string[];
  /** WCAG criteria found by @accesslint/core */
  alWcagCriteria: string[];
  criteriaDetail: CriterionPageResult[];
  timestamp: string;
}

export interface SiteAudit extends SiteResult {
  evidence?: AuditEvidence;
}

/** Per-criterion detail for a single page */
export interface CriterionPageResult {
  criterion: string;
  axeFound: boolean;
  alFound: boolean;
  axeRuleIds: string[];
  alRuleIds: string[];
  axeNodeCount: number;
  alNodeCount: number;
  axeElementCount?: number;
  alElementCount?: number;
  elementIntersection: number;
  elementUnion: number;
}

/** What page.evaluate returns from the browser context */
export interface BrowserAuditResult {
  unresolvedNodes: { axe: number; accesslint: number };
  domElementCount: number;
  frameCount: number;
  axeFirst: boolean;
  axeTiming?: AuditTiming;
  alTiming?: AuditTiming;
  axeTimeMs: number;
  alTimeMs: number;
  axeStatus: "ok" | "error";
  alStatus: "ok" | "error";
  axeError: string | null;
  alError: string | null;
  axeViolations: { id: string; tags: string[]; nodeCount: number; impact: string | null }[];
  alViolations: { ruleId: string; count: number; impact: string }[];
  alRuleWcagMap: Record<string, string[]>;
  elementOverlap: Record<string, { axe: number; al: number; intersection: number; union: number }>;
  evidence?: AuditEvidence;
}

/** Aggregate concordance for a single WCAG criterion across all sites */
export interface CriterionConcordance {
  criterion: string;
  both: number;
  axeOnly: number;
  alOnly: number;
  neither: number;
  axeAlKappa: number;
  pabak: number;
  medianDepthRatio: number;
  medianJaccard: number;
  sampleSize: number;
  kappaCI: [number, number];
}

export interface BenchOptions {
  sampleSize: number;
  concurrency: number;
  timeout: number;
  outputFile: string;
  seed?: number;
  shardIndex?: number;
  shardTotal?: number;
}

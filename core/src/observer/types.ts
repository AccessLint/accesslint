import type { AuditOptions, AuditResult, Violation } from "@accesslint/core";
import type { FocusObservation, FocusPreview } from "./focus";

export type ObservationId = number | string;
export type ObservationAudit = Pick<AuditResult, "violations" | "skippedRules">;
export type ObservedViolation = Pick<Violation, "ruleId" | "selector" | "impact" | "message">;

export interface ControlState {
  expanded?: string;
  pressed?: string;
  invalid?: string;
  checked?: string | boolean;
  selected?: string;
  busy?: string;
  open?: boolean;
  message?: string;
}

export interface ControlChange {
  target: string;
  from: ControlState | null;
  to: ControlState | null;
}

export interface ObservationSnapshot {
  states: Record<string, ControlState>;
  violations: ObservedViolation[];
  skippedRules: AuditResult["skippedRules"];
}

export interface ObservationGroup {
  rule: string;
  count: number;
  targets: string[];
  example: string;
}

export interface ObservationSummary {
  total: number;
  existing?: ObservationGroup[];
  added?: ObservationGroup[];
  cleared?: ObservationGroup[];
  unknown?: ObservationGroup[];
  skipped?: string[];
}

interface ObservationBase {
  id: ObservationId;
  path: string;
  focus: FocusObservation | null;
  scroll: [number, number];
  overflowX: number;
  ms: { observe: number; scan: number };
}

export interface PendingObservation extends ObservationBase {
  settled: false;
  audit: { pending: true };
}

export interface SettledObservation extends ObservationBase {
  settled: true;
  source: "scan" | "provided";
  baseline: boolean;
  comparedTo: ObservationId | null;
  open: string[];
  changes?: ControlChange[];
  moreChanges?: number;
  audit: ObservationSummary;
  snapshot?: ObservationSnapshot;
}

export type Observation = PendingObservation | SettledObservation;

export interface ObserverOptions {
  quietMs?: number;
  timeoutMs?: number;
  preferTestIds?: boolean;
  includeSnapshot?: boolean;
  audit?: Pick<
    AuditOptions,
    "disabledRules" | "includeAAA" | "componentMode" | "includeShadowDom" | "locale"
  >;
  onReport?: (report: Observation) => void | Promise<void>;
}

export interface AccessibilityObserver {
  observe(id: ObservationId): Promise<Observation>;
  record(id: ObservationId, audit: ObservationAudit): Promise<SettledObservation>;
  preview(): FocusPreview | null;
  close(): void;
}

import type {
  ControlChange,
  ObservationGroup,
  ObservationSnapshot,
  ObservationSummary,
  ObservedViolation,
} from "./types";

function groups(violations: ObservedViolation[]): ObservationGroup[] {
  const byRule = new Map<string, ObservationGroup>();
  for (const { ruleId, selector, message } of violations) {
    let group = byRule.get(ruleId);
    if (!group) {
      group = { rule: ruleId, count: 0, targets: [], example: message };
      byRule.set(ruleId, group);
    }
    group.count++;
    if (group.targets.length < 3) group.targets.push(selector);
  }
  return [...byRule.values()];
}

const key = (item: ObservedViolation) => item.ruleId + "\0" + item.selector;

export function auditSummary(
  previous: ObservationSnapshot | undefined,
  current: ObservationSnapshot,
): ObservationSummary {
  const result: ObservationSummary = { total: current.violations.length };
  const skipped = new Set(current.skippedRules.map(({ ruleId }) => ruleId));
  if (skipped.size) result.skipped = [...skipped];
  if (!previous) {
    result.existing = groups(current.violations);
    return result;
  }

  const priorSkipped = new Set(previous.skippedRules.map(({ ruleId }) => ruleId));
  const before = new Set(previous.violations.map(key));
  const after = new Set(current.violations.map(key));
  const added = current.violations.filter((item) => !before.has(key(item)));
  const unknown = added.filter((item) => priorSkipped.has(item.ruleId));
  result.added = groups(added.filter((item) => !priorSkipped.has(item.ruleId)));
  result.cleared = groups(
    previous.violations.filter((item) => !after.has(key(item)) && !skipped.has(item.ruleId)),
  );
  if (unknown.length) result.unknown = groups(unknown);
  return result;
}

export function controlChanges(previous: ObservationSnapshot, current: ObservationSnapshot) {
  const targets = new Set([...Object.keys(previous.states), ...Object.keys(current.states)]);
  const changes: ControlChange[] = [];
  let moreChanges = 0;
  for (const target of targets) {
    const from = previous.states[target] ?? null;
    const to = current.states[target] ?? null;
    if (JSON.stringify(from) === JSON.stringify(to)) continue;
    if (changes.length < 6)
      changes.push({ target, from: from && { ...from }, to: to && { ...to } });
    else moreChanges++;
  }
  return moreChanges ? { changes, moreChanges } : { changes };
}

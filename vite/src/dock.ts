import type { DevToolsMessageHandle, DevToolsMessagesClient } from "@vitejs/devtools-kit";
import type { DockClientScriptContext } from "@vitejs/devtools-kit/client";
import { auditPage } from "./audit.js";

const levels = {
  critical: "error",
  serious: "error",
  moderate: "warn",
  minor: "info",
} as const;

let findings: DevToolsMessageHandle[] = [];
let activeAudit: Promise<void> | undefined;

async function report(messages: DevToolsMessagesClient) {
  const summary = await messages.add({
    id: "accesslint:summary",
    message: "Checking accessibility…",
    level: "info",
    status: "loading",
    notify: true,
  });
  try {
    const { violations, skippedRules } = await auditPage();
    await Promise.all(findings.map((finding) => finding.dismiss()));
    findings = [];
    for (const { ruleId, message, selector, impact } of violations) {
      const finding = await messages.add({
        message,
        description: selector,
        elementPosition: { selector },
        labels: [ruleId, impact],
        level: levels[impact],
      });
      findings.push(finding);
    }
    const count = violations.length;
    const skipped = skippedRules.length;
    const result = `AccessLint found ${count} ${count === 1 ? "issue" : "issues"}`;
    await summary.update({
      message: skipped ? `${result} (${skipped} skipped)` : result,
      description: skippedRules.map(({ ruleId, error }) => `${ruleId}: ${error}`).join("\n"),
      level: count || skipped ? "warn" : "success",
      status: "idle",
    });
  } catch (error) {
    await summary.update({
      message: "AccessLint could not finish the audit",
      description: String(error),
      level: "error",
      status: "idle",
    });
  }
}

export default function checkAccessibility({ messages }: DockClientScriptContext) {
  activeAudit ??= report(messages).finally(() => {
    activeAudit = undefined;
  });
  return activeAudit;
}

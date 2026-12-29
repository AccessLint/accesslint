import { auditPage } from "./audit.js";

async function audit() {
  const { violations } = await auditPage();
  return violations.map(({ ruleId, message, selector, impact }) => ({
    ruleId,
    message,
    selector,
    impact,
  }));
}

const accesslint = {
  name: "AccessLint",
  description: "Accessibility checks for the current page",
  tools: [
    {
      name: "audit_accessibility",
      description: "Check the live DOM for accessibility violations and return affected selectors.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: audit,
    },
  ],
};

window.addEventListener("devtoolstooldiscovery", (event) => {
  if ("respondWith" in event && typeof event.respondWith === "function") {
    event.respondWith(accesslint);
  }
});

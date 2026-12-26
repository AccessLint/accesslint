import { defineRefreshRule, REFRESH_SELECTOR } from "./refresh";

export const metaRefreshNoException = defineRefreshRule({
  id: "enough-time/meta-refresh-no-exception",
  actRuleIds: ["bisz58"],
  description: "Meta refresh must not be used with a delay (no exceptions).",
  guidance:
    "Automatic page refreshes and delayed redirects disorient users. Instant redirects (delay=0) are acceptable, but any positive delay is not. Use server-side redirects instead.",
  applicable: (doc) => {
    for (const meta of doc.querySelectorAll(REFRESH_SELECTOR)) {
      const content = meta.getAttribute("content") ?? "";
      if (/^\d+\s*[;,]/i.test(content) && /url\s*=/i.test(content)) return true;
    }
    return false;
  },
  // Delay 0 with valid URL is OK; this redirect wins, stop checking
  maxDelay: Infinity,
  redirectMessage: (seconds) =>
    `Page has a ${seconds}-second meta refresh delay. Use a server-side redirect instead.`,
  // Same-page refresh (no URL)
  refreshMessage: (seconds) =>
    `Page has a ${seconds}-second meta refresh delay. Remove the auto-refresh or provide user control.`,
});

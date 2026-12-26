import { defineRefreshRule, REFRESH_SELECTOR } from "./refresh";

export const metaRefresh = defineRefreshRule({
  id: "enough-time/meta-refresh",
  actRuleIds: ["bc659a"],
  description: "Meta refresh must not redirect or refresh automatically.",
  guidance:
    "Automatic page refreshes or redirects can disorient users, especially those using screen readers or with cognitive disabilities. They may lose their place or not have time to read content. If a redirect is needed, use a server-side redirect (HTTP 301/302) instead. For timed refreshes, provide user controls.",
  applicable: (doc) => {
    const meta = doc.querySelector(REFRESH_SELECTOR);
    if (!meta) return false;
    return /^\d/.test(meta.getAttribute("content") ?? "");
  },
  // Delay 0 or > 72000 is OK; this redirect wins so stop checking
  // seconds == 0 or > 72000 with no URL: skip, check next meta
  maxDelay: 72000,
  redirectMessage: (seconds) =>
    `Page redirects after ${seconds} seconds without warning. Use server-side redirect.`,
  // No valid URL = same-page refresh
  refreshMessage: (seconds) =>
    `Page auto-refreshes after ${seconds} seconds. Provide user control over refresh.`,
});

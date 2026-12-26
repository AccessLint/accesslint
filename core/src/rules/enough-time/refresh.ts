import { createViolation } from "../define-rule";
import type { Rule } from "../types";

export const REFRESH_SELECTOR = 'meta[http-equiv="refresh"]';

/**
 * Parse a meta refresh content attribute, extracting the delay in seconds
 * and whether it contains a valid URL redirect.
 */
function parseMetaRefreshContent(
  content: string,
): { seconds: number; hasValidUrl: boolean } | null {
  const match = content.match(/^(\d+)/);
  if (!match) return null;
  const seconds = parseInt(match[1], 10);

  // Valid URL redirect: number followed by ; or , then either:
  //   - url= prefix (with any URL, including relative), or
  //   - an absolute http(s) URL
  const hasValidUrl =
    /^\d+\s*[;,]\s*url\s*=/i.test(content) || /^\d+\s*[;,]\s*['"]?\s*https?:/i.test(content);

  return { seconds, hasValidUrl };
}

interface RefreshRule extends Pick<
  Rule,
  "id" | "actRuleIds" | "description" | "guidance" | "applicable"
> {
  maxDelay: number;
  redirectMessage(seconds: number): string;
  refreshMessage(seconds: number): string;
}

export function defineRefreshRule({
  maxDelay,
  redirectMessage,
  refreshMessage,
  ...metadata
}: RefreshRule): Rule {
  return {
    ...metadata,
    category: "enough-time",
    wcag: ["2.2.1"],
    level: "A",
    tags: ["page-level"],
    fixability: "mechanical",
    run(doc) {
      // Iterate through all meta refresh tags.  For URL redirects, the first
      // one with a validly-formed URL wins (the browser acts on it).
      for (const refresh of doc.querySelectorAll(REFRESH_SELECTOR)) {
        const parsed = parseMetaRefreshContent(refresh.getAttribute("content") ?? "");
        if (!parsed) continue;
        const { seconds, hasValidUrl } = parsed;

        if (seconds === 0 || seconds > maxDelay) {
          if (hasValidUrl) return [];
          continue;
        }

        // This is the effective redirect
        const message = hasValidUrl ? redirectMessage(seconds) : refreshMessage(seconds);
        return [
          createViolation(metadata.id, refresh, {
            impact: "critical",
            message,
            fix: { type: "remove-element" },
          }),
        ];
      }
      return [];
    },
  };
}

import type { Rule } from "../types";
import { createViolation } from "../define-rule";

const VIEWPORT_SELECTOR = 'meta[name="viewport"]';

function disablesScaling(value: string): boolean {
  // Check for user-scalable=no or numeric values that disable scaling.
  // Browsers treat values between -1 and 1 (exclusive) as disabling zoom.
  const scale = parseFloat(value);
  return value === "no" || (scale > -1 && scale < 1);
}

export const metaViewport: Rule = {
  id: "distinguishable/meta-viewport",
  category: "distinguishable",
  actRuleIds: ["b4f0c3"],
  wcag: ["1.4.4"],
  level: "AA",
  tags: ["page-level"],
  fixability: "mechanical",
  browserHint:
    "After fixing the viewport meta tag, resize the viewport to 320px wide and screenshot to verify content remains readable and usable.",
  description: "Viewport meta tag must not disable user scaling.",
  guidance:
    "Users with low vision need to zoom content up to 200% or more. Setting user-scalable=no or maximum-scale=1 prevents zooming and fails WCAG. Remove these restrictions. If your layout breaks at high zoom, fix the responsive design rather than preventing zoom.",
  applicable: (doc) => doc.querySelector(VIEWPORT_SELECTOR) !== null,
  run(doc) {
    const viewport = doc.querySelector(VIEWPORT_SELECTOR);
    if (!viewport) return [];

    const violations = [];
    const content = viewport.getAttribute("content") || "";
    const directives = content.toLowerCase();
    const context = `content: "${content}"`;

    const userScalable = directives.match(/(?:^|[\s,;])user-scalable\s*=\s*([^\s,;]+)/)?.[1];
    if (userScalable && disablesScaling(userScalable)) {
      violations.push(
        createViolation(metaViewport.id, viewport, {
          impact: "critical",
          message: `Viewport disables user scaling (user-scalable=${userScalable}). Remove this restriction.`,
          context,
          fix: {
            type: "suggest",
            suggestion: "Remove user-scalable=no from the viewport meta content attribute",
          },
        }),
      );
    }

    // Check for maximum-scale < 2 (including "yes" which browsers treat as 1)
    const maximumScale = directives.match(/(?:^|[\s,;])maximum-scale\s*=\s*([\d.]+|yes)/)?.[1];
    const maxScale = maximumScale === "yes" ? 1 : parseFloat(maximumScale ?? "");
    if (maxScale < 2) {
      violations.push(
        createViolation(metaViewport.id, viewport, {
          impact: "critical",
          message: `Viewport maximum-scale=${maxScale} restricts zooming. Set to at least 2 or remove.`,
          context,
          fix: {
            type: "suggest",
            suggestion:
              "Remove maximum-scale or set it to at least 2 in the viewport meta content attribute",
          },
        }),
      );
    }

    return violations;
  },
};

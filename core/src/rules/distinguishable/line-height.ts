import { defineTextSpacingRule } from "./text-spacing-helpers";

export const lineHeight = defineTextSpacingRule({
  property: "line-height",
  threshold: 1.5,
  actRuleIds: ["78fd32"],
  description: "Line height set with !important in style attributes must be at least 1.5.",
  guidance:
    "WCAG 1.4.12 requires users to be able to override text spacing. Using !important on line-height with a value below 1.5 prevents this. Either increase the value to at least 1.5 or remove !important.",
});

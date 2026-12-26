import { defineTextSpacingRule } from "./text-spacing-helpers";

export const letterSpacing = defineTextSpacingRule({
  property: "letter-spacing",
  threshold: 0.12,
  actRuleIds: ["24afc2"],
  description: "Letter spacing set with !important in style attributes must be at least 0.12em.",
  guidance:
    "WCAG 1.4.12 requires users to be able to override text spacing. Using !important on letter-spacing with a value below 0.12em prevents this. Either increase the value to at least 0.12em or remove !important.",
});

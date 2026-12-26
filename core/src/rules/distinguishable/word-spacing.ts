import { defineTextSpacingRule } from "./text-spacing-helpers";

export const wordSpacing = defineTextSpacingRule({
  property: "word-spacing",
  threshold: 0.16,
  actRuleIds: ["9e45ec"],
  description: "Word spacing set with !important in style attributes must be at least 0.16em.",
  guidance:
    "WCAG 1.4.12 requires users to be able to override text spacing. Using !important on word-spacing with a value below 0.16em prevents this. Either increase the value to at least 0.16em or remove !important.",
});

import { defineContrastRule } from "./color-contrast-helpers";

export const colorContrastEnhanced = defineContrastRule({
  id: "distinguishable/color-contrast-enhanced",
  actRuleIds: ["09o5cg"],
  wcag: ["1.4.6"],
  level: "AAA",
  description: "Text elements must have enhanced color contrast against the background (WCAG AAA).",
  guidance:
    "WCAG SC 1.4.6 (AAA) requires a contrast ratio of at least 7:1 for normal text and 4.5:1 for large text (>=24px or >=18.66px bold). Higher contrast benefits users with low vision, aging eyes, or poor screen conditions. Increase the contrast by darkening the text or lightening the background, or vice versa.",
});

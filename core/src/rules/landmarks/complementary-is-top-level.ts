import { defineElementRule } from "../define-rule";

const OTHER_SECTIONS =
  'article, nav, section[aria-label], section[aria-labelledby], [role="article"], [role="navigation"], [role="region"]';

export const complementaryIsTopLevel = defineElementRule({
  id: "landmarks/complementary-is-top-level",
  wcag: [],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "Aside (complementary) landmark should be top-level or directly inside main.",
  guidance:
    "The complementary landmark (aside) should be top-level or a direct child of main. Nesting aside deep within other landmarks reduces its discoverability for screen reader users navigating by landmarks.",
  selector: 'aside, [role="complementary"]',
  skipAriaHidden: false,
  check(aside) {
    // Allowed: top-level or direct child of main
    const parent = aside.parentElement;
    if (!parent || parent.matches('body, main, [role="main"]')) return;

    // Check if nested in other sectioning elements
    if (!aside.closest(OTHER_SECTIONS)) return;
    return {
      impact: "moderate",
      message: "Complementary landmark should be top-level.",
    };
  },
});

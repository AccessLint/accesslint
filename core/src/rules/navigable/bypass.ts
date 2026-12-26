import { defineDocumentRule } from "../define-rule";

const BYPASS_LANDMARKS = [
  'main, [role="main"]',
  'nav, [role="navigation"]',
  'aside, [role="complementary"]',
  'header, [role="banner"]',
  'footer, [role="contentinfo"]',
  '[role="search"], [role="region"]',
].join(", ");

export const bypass = defineDocumentRule({
  id: "navigable/bypass",
  actRuleIds: ["cf77f2"],
  wcag: ["2.4.1"],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "Page must have a mechanism to bypass repeated blocks of content.",
  guidance:
    'Keyboard users must be able to skip repetitive content like navigation. Provide a skip link at the top of the page that links to the main content (e.g., <a href="#main">Skip to main content</a>), or use a <main> landmark. Screen readers can jump directly to landmarks, so a properly marked-up <main> element satisfies this requirement.',
  check(doc) {
    // Check for any ARIA landmark (main, nav, aside, header/banner, footer/contentinfo)
    if (doc.querySelector(BYPASS_LANDMARKS)) return;

    // Check for skip link (link pointing to same-page anchor near top of body)
    for (const link of doc.querySelectorAll('a[href^="#"]')) {
      const targetId = link.getAttribute("href")?.slice(1);
      if (targetId && doc.getElementById(targetId)) return;
    }

    // Check for heading structure that allows navigation
    if (doc.querySelector("h1, h2, h3, [role='heading']")) return;

    return {
      impact: "serious",
      message:
        "Page has no mechanism to bypass repeated content. Add a <main> landmark or skip link.",
      context:
        "Missing: no landmarks (<main>, <nav>, <header>, <footer>), no skip link, no headings",
    };
  },
});

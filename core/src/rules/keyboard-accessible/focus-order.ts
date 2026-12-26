import { defineElementRule } from "../define-rule";
import { isComputedHidden, isValidRole } from "../utils/aria";
import { isInteractiveRole } from "./nested-interactive";
import { scrollDistance } from "./scrollable-region";

const NON_INTERACTIVE_TAGS = new Set([
  "div",
  "span",
  "p",
  "section",
  "article",
  "header",
  "footer",
  "main",
  "nav",
  "aside",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "ul",
  "ol",
  "li",
  "dl",
  "dt",
  "dd",
  "table",
  "tr",
  "td",
  "th",
]);

export const focusOrder = defineElementRule({
  id: "keyboard-accessible/focus-order",
  wcag: [],
  tags: ["best-practice"],
  level: "A",
  fixability: "contextual",
  description:
    "Non-interactive elements with tabindex='0' must have an interactive ARIA role so assistive technologies can convey their purpose.",
  guidance:
    "When adding tabindex='0' to non-interactive elements like <div> or <span>, screen readers announce them generically. Add an appropriate role (button, link, tab, etc.) so users understand the element's purpose. Also add keyboard event handlers (Enter/Space for buttons, Enter for links). Consider using native interactive elements instead.",
  selector: '[tabindex="0"]',
  skipAriaHidden: false,
  check(el) {
    const tag = el.tagName.toLowerCase();
    if (!NON_INTERACTIVE_TAGS.has(tag)) return;
    if (isComputedHidden(el) || scrollDistance(el) > 0) return;

    const role = el.getAttribute("role")?.trim().toLowerCase().split(/\s+/).find(isValidRole);
    if (role && isInteractiveRole(role)) return;

    return {
      impact: "moderate",
      message: `Non-interactive <${tag}> with tabindex="0" has no interactive role.`,
    };
  },
});

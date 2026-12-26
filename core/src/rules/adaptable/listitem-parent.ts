import { defineElementRule } from "../define-rule";

export const listitemParent = defineElementRule({
  id: "adaptable/listitem-parent",
  wcag: ["1.3.1"],
  level: "A",
  fixability: "contextual",
  description: "<li> elements must be contained in a <ul>, <ol>, or <menu>.",
  guidance:
    "List items (<li>) only have semantic meaning inside a list container (<ul>, <ol>, or <menu>). Without a list parent, screen readers will not announce 'list with N items' or allow users to skip between items using list navigation shortcuts. Wrap <li> elements in the appropriate list container — <ul> for unordered lists, <ol> for ordered/numbered lists.",
  selector: "li",
  check(el) {
    const parent = el.parentElement;
    if (!parent) return;

    // Valid parents: ul, ol, menu (native), or any element with role="list"
    if (["ul", "ol", "menu"].includes(parent.tagName.toLowerCase())) return;
    if (parent.getAttribute("role")?.trim().toLowerCase() === "list") return;

    return {
      impact: "serious",
      message: "<li> is not contained in a <ul>, <ol>, or <menu>.",
    };
  },
});

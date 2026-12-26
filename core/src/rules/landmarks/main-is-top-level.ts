import { defineElementRule } from "../define-rule";
import { MAIN_SELECTOR } from "./constants";

const OTHER_LANDMARKS =
  'article, aside, nav, section[aria-label], section[aria-labelledby], [role="article"], [role="complementary"], [role="navigation"], [role="region"]';

export const mainIsTopLevel = defineElementRule({
  id: "landmarks/main-is-top-level",
  wcag: [],
  level: "A",
  tags: ["best-practice", "page-level"],
  fixability: "contextual",
  description: "Main landmark should not be nested within another landmark.",
  guidance:
    "Screen readers provide a shortcut to jump directly to the main landmark. When <main> is nested inside another landmark (article, aside, nav, or section), some screen readers may not list it as a top-level landmark, making it harder to find. Move <main> outside any sectioning elements so it sits at the top level of the document.",
  selector: MAIN_SELECTOR,
  skipAriaHidden: false,
  check(main) {
    // Check if nested in other landmarks (not just sectioning elements, but other landmarks)
    if (!main.parentElement?.closest(OTHER_LANDMARKS)) return;
    return {
      impact: "moderate",
      message: "Main landmark is nested within another landmark.",
    };
  },
});

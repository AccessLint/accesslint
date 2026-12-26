import { MAIN_SELECTOR } from "./constants";
import { defineLandmarkCountRule } from "./landmark-rules";

export const noDuplicateMain = defineLandmarkCountRule({
  id: "landmarks/no-duplicate-main",
  selector: MAIN_SELECTOR,
  landmarkName: "main",
  description: "Page should not have more than one main landmark.",
  guidance:
    "Only one main landmark should exist per page. The main landmark identifies the primary content area. If you have multiple content sections, use <section> with appropriate headings instead of multiple main elements.",
  scope: "all",
});

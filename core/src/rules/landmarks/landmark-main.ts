import { MAIN_SELECTOR } from "./constants";
import { defineLandmarkCountRule } from "./landmark-rules";

export const landmarkMain = defineLandmarkCountRule({
  id: "landmarks/landmark-main",
  selector: MAIN_SELECTOR,
  landmarkName: "main",
  required: true,
  scope: "all",
  description: "Page should have exactly one main landmark.",
  guidance:
    "The main landmark contains the primary content of the page. Screen readers allow users to jump directly to main content. Use a single <main> element (or role='main') to wrap the central content, excluding headers, footers, and navigation.",
});

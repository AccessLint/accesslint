import type { Rule } from "../types";
import { createViolation } from "../define-rule";
import { isAriaHidden } from "../utils/aria";
import { isHiddenFrame } from "./frame-helpers";

function groupFramesByTitle(doc: Document): Map<string, Element[]> {
  const groups = new Map<string, Element[]>();
  for (const frame of doc.querySelectorAll("iframe[title], frame[title]")) {
    if (isAriaHidden(frame) || isHiddenFrame(frame)) continue;

    const title = frame.getAttribute("title")?.trim().toLowerCase();
    if (!title) continue;
    const group = groups.get(title);
    if (group) group.push(frame);
    else groups.set(title, [frame]);
  }
  return groups;
}

export const frameTitleUnique: Rule = {
  id: "labels-and-names/frame-title-unique",
  category: "labels-and-names",
  actRuleIds: ["4b1c6c"],
  wcag: ["4.1.2"],
  level: "A",
  tags: ["best-practice"],
  fixability: "contextual",
  description: "Frame titles should be unique.",
  guidance:
    "When multiple frames have identical titles, screen reader users cannot distinguish between them. Give each frame a unique, descriptive title that explains its specific purpose or content.",
  run(doc) {
    const violations = [];
    for (const frames of groupFramesByTitle(doc).values()) {
      // Report all but the first as violations
      for (const frame of frames.slice(1)) {
        violations.push(
          createViolation(frameTitleUnique.id, frame, {
            impact: "moderate",
            message: "Frame title is not unique. Use a distinct title for each frame.",
          }),
        );
      }
    }
    return violations;
  },
};

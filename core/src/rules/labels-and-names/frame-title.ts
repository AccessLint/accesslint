import { defineElementRule } from "../define-rule";
import { getAccessibleName } from "../utils/aria";
import { isHiddenFrame } from "./frame-helpers";

export const frameTitle = defineElementRule({
  id: "labels-and-names/frame-title",
  actRuleIds: ["cae760"],
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  browserHint:
    "Screenshot the iframe to see what content it displays, then add a title describing its purpose.",
  description: "Frames must have an accessible name.",
  guidance:
    "Screen readers announce frame titles when users navigate frames. Add a title attribute to <iframe> and <frame> elements that describes the frame's purpose (e.g., <iframe title='Video player'>). Avoid generic titles like 'frame' or 'iframe'. If the frame is decorative, use aria-hidden='true'.",
  selector: "iframe, frame",
  check(frame) {
    if (isHiddenFrame(frame)) return;
    if (getAccessibleName(frame)) return;

    const src = frame.getAttribute("src");
    return {
      impact: "serious",
      message: "Frame is missing an accessible name. Add a title attribute.",
      context: src ? `src: "${src}"` : undefined,
      fix: { type: "add-attribute", attribute: "title", value: "" },
    };
  },
});

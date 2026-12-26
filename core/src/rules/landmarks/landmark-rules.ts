import type { Rule } from "../types";
import { createViolation, defineElementRule } from "../define-rule";
import { isComputedHidden } from "../utils/aria";
import { SECTIONING_SELECTOR } from "./constants";

interface LandmarkRule {
  id: string;
  selector: string;
  landmarkName: string;
  description: string;
  guidance: string;
}

function visibleLandmarks(doc: Document, selector: string): Element[] {
  return Array.from(doc.querySelectorAll(selector)).filter((element) => !isComputedHidden(element));
}

/**
 * Factory for "nested landmark" rules. These rules check that elements with
 * a given role are not nested inside sectioning content.
 */
export function defineNestedLandmarkRule({ landmarkName, ...metadata }: LandmarkRule): Rule {
  return defineElementRule({
    ...metadata,
    wcag: [],
    level: "A",
    tags: ["best-practice", "page-level"],
    fixability: "contextual",
    skipAriaHidden: false,
    check(element) {
      if (isComputedHidden(element) || !element.closest(SECTIONING_SELECTOR)) return;
      return {
        impact: "moderate",
        message: `${landmarkName} landmark is nested within another landmark.`,
      };
    },
  });
}

/**
 * Factory for "no duplicate landmark" rules. These rules check that at most
 * one top-level element matches a given selector.
 */
export function defineLandmarkCountRule({
  selector,
  landmarkName,
  scope,
  required = false,
  ...metadata
}: LandmarkRule & { scope: "top-level" | "all"; required?: boolean }): Rule {
  return {
    ...metadata,
    category: "landmarks",
    wcag: [],
    level: "A",
    tags: ["best-practice", "page-level"],
    fixability: "contextual",
    run(doc) {
      const visible = visibleLandmarks(doc, selector);
      const candidates =
        scope === "top-level"
          ? visible.filter((element) => !element.closest(SECTIONING_SELECTOR))
          : visible;
      if (required && candidates.length === 0) {
        return [
          {
            ruleId: metadata.id,
            selector: "html",
            html: "<html>",
            impact: "moderate",
            message: `Page has no ${landmarkName} landmark.`,
          },
        ];
      }
      return candidates.slice(1).map((element) =>
        createViolation(metadata.id, element, {
          impact: "moderate",
          message: `Page has multiple ${landmarkName} landmarks.`,
        }),
      );
    },
  };
}

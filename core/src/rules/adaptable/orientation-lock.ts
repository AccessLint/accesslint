import type { Rule } from "../types";
import { createViolation } from "../define-rule";

/**
 * Convert an angle value to degrees.
 */
function toDegrees(num: number, unit: string): number {
  switch (unit.toLowerCase()) {
    case "deg":
      return num;
    case "rad":
      return (num * 180) / Math.PI;
    case "turn":
      return num * 360;
    case "grad":
      return num * 0.9;
    default:
      return NaN;
  }
}

/**
 * Normalize degrees to 0–360 and check if close to 90° or 270° (±5°).
 */
function isLockedAngle(degrees: number): boolean {
  if (isNaN(degrees)) return false;
  const normalized = ((degrees % 360) + 360) % 360;
  return Math.abs(normalized - 90) <= 5 || Math.abs(normalized - 270) <= 5;
}

function isLockedMatrix(match: RegExpMatchArray | null): boolean {
  if (!match) return false;
  const cosine = parseFloat(match[1]);
  const sine = parseFloat(match[2]);
  return isLockedAngle(Math.atan2(sine, cosine) * (180 / Math.PI));
}

/**
 * Check if a CSS transform value rotates close to 90 or 270 degrees (±5°),
 * which would lock the orientation.
 */
function isOrientationLockTransform(value: string): boolean {
  // rotate(Xdeg) or rotateZ(Xdeg)
  const rotateMatch = value.match(/rotate[Z]?\(\s*(-?[\d.]+)(deg|rad|turn|grad)\s*\)/i);
  if (rotateMatch) {
    const degrees = toDegrees(parseFloat(rotateMatch[1]), rotateMatch[2]);
    if (isLockedAngle(degrees)) return true;
  }

  // matrix(a, b, c, d, tx, ty) — 2D transform matrix
  // For rotation θ: matrix(cos θ, sin θ, -sin θ, cos θ, 0, 0)
  const matrixMatch = value.match(
    /matrix\(\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)/i,
  );
  if (isLockedMatrix(matrixMatch)) return true;

  // matrix3d — 4x4 transform matrix (column-major)
  // For rotation θ around Z: matrix3d(cos θ, sin θ, 0, 0, -sin θ, cos θ, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)
  const matrix3dMatch = value.match(
    /matrix3d\(\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)\s*,\s*(-?[\d.e]+)/i,
  );
  return isLockedMatrix(matrix3dMatch);
}

/**
 * Check if a standalone rotate property value represents an orientation lock.
 */
function isOrientationLockRotate(value: string): boolean {
  const match = value.match(/(-?[\d.]+)(deg|rad|turn|grad)/i);
  if (!match) return false;
  const degrees = toDegrees(parseFloat(match[1]), match[2]);
  return isLockedAngle(degrees);
}

function locksOrientation(mediaBody: string): boolean {
  // Check for transform property with rotation close to 90/270 degrees
  const transform = mediaBody.match(/transform\s*:\s*([^;]+)/i);
  if (transform && isOrientationLockTransform(transform[1])) return true;

  // Check for standalone rotate CSS property
  const rotate = mediaBody.match(/(?:^|[{;\s])rotate\s*:\s*([^;]+)/i);
  return !!rotate && isOrientationLockRotate(rotate[1]);
}

export const orientationLock: Rule = {
  id: "adaptable/orientation-lock",
  category: "adaptable",
  actRuleIds: ["b33eff"],
  wcag: ["1.3.4"],
  level: "AA",
  tags: ["page-level"],
  fixability: "contextual",
  description: "Page orientation must not be restricted using CSS transforms.",
  guidance:
    "Users with motor disabilities may mount their device in a fixed orientation. Using CSS transforms with @media (orientation: portrait/landscape) to rotate content 90° effectively locks the page to one orientation. Remove the orientation-dependent transform and use responsive design instead.",
  applicable: (doc) =>
    Array.from(doc.querySelectorAll("style")).some((s) =>
      (s.textContent ?? "").toLowerCase().includes("orientation"),
    ),
  run(doc) {
    const violations = [];

    // Check <style> elements for @media orientation queries with transforms
    for (const style of doc.querySelectorAll("style")) {
      const css = style.textContent || "";

      // Find @media blocks with orientation queries
      const mediaRegex =
        /@media[^{]*\borientation\s*:\s*(portrait|landscape)\b[^{]*\{([^}]*\{[^}]*\}[^}]*)\}/gi;
      for (const [, orientation, mediaBody] of css.matchAll(mediaRegex)) {
        if (!locksOrientation(mediaBody)) continue;

        violations.push(
          createViolation(orientationLock.id, style, {
            impact: "serious",
            message: `CSS locks page orientation via @media (orientation: ${orientation}) with a 90° transform.`,
          }),
        );
      }
    }
    return violations;
  },
};

import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { orientationLock } from "./orientation-lock";

const RULE_ID = "adaptable/orientation-lock";

describe(RULE_ID, () => {
  it("reports a quarter turn in portrait mode", () => {
    expectViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { transform: rotate(90deg); } }</style>",
      { targets: ["style"], ruleId: RULE_ID, impact: "serious", messageMatches: /portrait/ },
    );
  });

  it("accepts the same rotation outside orientation queries", () => {
    expectNoViolations(
      orientationLock,
      "<style>@media (max-width: 768px) { body { transform: rotate(90deg); } }</style>",
    );
  });

  it("accepts an orientation query without rotation", () => {
    expectNoViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { width: 100%; } }</style>",
    );
  });

  it("accepts a smaller rotation in portrait mode", () => {
    expectNoViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { transform: rotate(45deg); } }</style>",
    );
  });

  it("reports a 270 degree rotation in landscape mode", () => {
    expectViolations(
      orientationLock,
      "<style>@media (orientation: landscape) { body { transform: rotate(270deg); } }</style>",
      { targets: ["style"], messageMatches: /landscape/ },
    );
  });

  it("reports a quarter turn around the Z axis", () => {
    expectViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { transform: rotateZ(0.25turn); } }</style>",
      { targets: ["style"] },
    );
  });

  it("reports a matrix encoding a quarter turn", () => {
    // matrix for 90deg: matrix(0, 1, -1, 0, 0, 0)
    expectViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { transform: matrix(0, 1, -1, 0, 0, 0); } }</style>",
      { targets: ["style"] },
    );
  });

  it("reports the standalone rotate property", () => {
    expectViolations(
      orientationLock,
      "<style>@media (orientation: portrait) { body { rotate: 100grad; } }</style>",
      { targets: ["style"] },
    );
  });
});

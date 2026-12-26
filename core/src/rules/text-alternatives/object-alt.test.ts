import { describe, expect, it } from "vitest";
import { objectAlt } from "./object-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/object-alt";

describe(RULE_ID, () => {
  it("reports an unnamed object and suggests adding aria-label", () => {
    const [violation] = expectViolations(objectAlt, '<object data="interview.mp3"></object>', {
      targets: ["object"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts an object named by aria-label", () => {
    expectNoViolations(
      objectAlt,
      '<object data="interview.mp3" aria-label="Radio interview"></object>',
    );
  });

  it("accepts an object named by aria-labelledby", () => {
    expectNoViolations(
      objectAlt,
      `<span id="caption">Park map</span>
      <object data="map.svg" aria-labelledby="caption"></object>`,
    );
  });

  it("accepts an object named by its title attribute", () => {
    expectNoViolations(objectAlt, '<object data="interview.mp3" title="Radio interview"></object>');
  });

  it("reports an object whose only text is fallback content", () => {
    expectViolations(objectAlt, '<object data="interview.mp3">Radio interview</object>', {
      targets: ["object"],
    });
  });

  it("reports an unnamed image object even when its fallback image has alt text", () => {
    expectViolations(
      objectAlt,
      '<object data="map.svg"><img src="map.png" alt="Park map"></object>',
      { targets: ["object"] },
    );
  });

  it("ignores a decorative object with role=presentation", () => {
    expectNoViolations(objectAlt, '<object data="divider.svg" role="presentation"></object>');
  });

  it("ignores a decorative object with role=none", () => {
    expectNoViolations(objectAlt, '<object data="divider.svg" role="none"></object>');
  });

  it("ignores an object hidden with aria-hidden", () => {
    expectNoViolations(objectAlt, '<object data="map.svg" aria-hidden="true"></object>');
  });
});

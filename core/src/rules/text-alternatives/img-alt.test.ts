import { describe, expect, it } from "vitest";
import { imgAlt } from "./img-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/img-alt";

describe(RULE_ID, () => {
  it("reports an unnamed image and suggests adding alt", () => {
    const [violation] = expectViolations(imgAlt, '<img src="lake.jpg">', {
      targets: ["img"],
      ruleId: RULE_ID,
      impact: "critical",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "alt" });
  });

  it("accepts an image with descriptive alt text", () => {
    expectNoViolations(imgAlt, '<img src="lake.jpg" alt="A sailboat crossing a lake">');
  });

  it("accepts empty alt text on a decorative image", () => {
    expectNoViolations(imgAlt, '<img src="divider.png" alt="">');
  });

  it("reports whitespace-only alt text and suggests replacing it", () => {
    const [violation] = expectViolations(imgAlt, '<img src="divider.png" alt="  ">', {
      targets: ["img"],
      impact: "critical",
    });
    expect(violation.fix).toMatchObject({ type: "set-attribute", attribute: "alt" });
  });

  it("reports both unnamed images and leaves the named image alone", () => {
    expectViolations(
      imgAlt,
      `<img src="lake.jpg">
      <img src="forest.jpg" alt="A trail through the forest">
      <img src="bridge.jpg">`,
      { targets: ['img[src="lake.jpg"]', 'img[src="bridge.jpg"]'] },
    );
  });

  it("accepts an image named by aria-label", () => {
    expectNoViolations(imgAlt, '<img src="lake.jpg" aria-label="A sailboat crossing a lake">');
  });

  it("accepts an image named by aria-labelledby", () => {
    expectNoViolations(
      imgAlt,
      `<span id="caption">A sailboat crossing a lake</span>
      <img src="lake.jpg" aria-labelledby="caption">`,
    );
  });

  it("ignores a decorative image with role=presentation", () => {
    expectNoViolations(imgAlt, '<img src="divider.png" role="presentation">');
  });

  it("ignores a decorative image with role=none", () => {
    expectNoViolations(imgAlt, '<img src="divider.png" role="none">');
  });

  it("ignores an image hidden with aria-hidden", () => {
    expectNoViolations(imgAlt, '<img src="lake.jpg" aria-hidden="true">');
  });

  it("ignores an image with the hidden attribute", () => {
    expectNoViolations(imgAlt, '<img src="lake.jpg" hidden>');
  });
});

import { describe, expect, it } from "vitest";
import { roleImgAlt } from "./role-img-alt";
import { expectNoViolations, expectViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/role-img-alt";

describe(RULE_ID, () => {
  it("reports an unnamed image role and suggests adding aria-label", () => {
    const [violation] = expectViolations(roleImgAlt, '<div role="img"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts an image role named by aria-label", () => {
    expectNoViolations(roleImgAlt, '<div role="img" aria-label="Warning icon"></div>');
  });

  it("accepts an image role named by aria-labelledby", () => {
    expectNoViolations(
      roleImgAlt,
      '<span id="desc">Warning icon</span><div role="img" aria-labelledby="desc"></div>',
    );
  });

  it("reports an image role with only star glyphs as content", () => {
    expectViolations(roleImgAlt, '<span role="img">★★★</span>', {
      targets: ["span"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("reports an image role with only descendant text as content", () => {
    expectViolations(roleImgAlt, '<span role="img"><span>Three stars</span></span>', {
      targets: ["[role=img]"],
    });
  });

  it("accepts an image role with star glyphs named by aria-label", () => {
    // Icon fonts often use this pattern
    expectNoViolations(roleImgAlt, '<span role="img" aria-label="Three stars">★★★</span>');
  });

  it("leaves unnamed native images to img-alt", () => {
    expectNoViolations(roleImgAlt, '<img role="img" src="photo.jpg">');
  });

  it("leaves unnamed SVG images to svg-img-alt", () => {
    expectNoViolations(roleImgAlt, '<svg role="img"><circle r="10"></circle></svg>');
  });

  it("ignores an unnamed image role hidden with aria-hidden", () => {
    expectNoViolations(roleImgAlt, '<div role="img" aria-hidden="true"></div>');
  });
});

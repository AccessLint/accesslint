import { describe, expect, it } from "vitest";
import { svgImgAlt } from "./svg-img-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/svg-img-alt";

describe(RULE_ID, () => {
  it("reports an unnamed SVG image and suggests adding aria-label", () => {
    const [violation] = expectViolations(
      svgImgAlt,
      '<svg role="img"><circle r="10"></circle></svg>',
      {
        targets: ["svg"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts an SVG image named by aria-label", () => {
    expectNoViolations(
      svgImgAlt,
      '<svg role="img" aria-label="Logo"><circle r="10"></circle></svg>',
    );
  });

  it("accepts an SVG image named by aria-labelledby", () => {
    expectNoViolations(
      svgImgAlt,
      '<span id="desc">Logo</span><svg role="img" aria-labelledby="desc"><circle r="10"></circle></svg>',
    );
  });

  it("reports an SVG image with a whitespace-only title element", () => {
    expectViolations(svgImgAlt, '<svg role="img"><title>  </title><circle r="10"></circle></svg>', {
      targets: ["svg"],
    });
  });

  it("accepts an SVG image named by a title element", () => {
    expectNoViolations(
      svgImgAlt,
      '<svg role="img"><title>Company logo</title><circle r="10"></circle></svg>',
    );
  });

  it("accepts an SVG image named by a title attribute", () => {
    expectNoViolations(svgImgAlt, '<svg role="img" title="Logo"><circle r="10"></circle></svg>');
  });

  it("ignores an unnamed SVG image hidden with aria-hidden", () => {
    expectNoViolations(
      svgImgAlt,
      '<svg role="img" aria-hidden="true"><circle r="10"></circle></svg>',
    );
  });

  it("reports an unnamed SVG graphics document", () => {
    expectViolations(
      svgImgAlt,
      '<svg role="graphics-document"><rect width="100" height="100"></rect></svg>',
      { targets: ["svg"] },
    );
  });

  it("reports the unnamed graphics symbol inside an SVG", () => {
    expectViolations(
      svgImgAlt,
      '<svg><g role="graphics-symbol"><circle r="5"></circle></g></svg>',
      { targets: ["svg > g"] },
    );
  });

  it("ignores an SVG without an explicit role", () => {
    expectNoViolations(svgImgAlt, '<svg><circle r="10"></circle></svg>');
  });
});

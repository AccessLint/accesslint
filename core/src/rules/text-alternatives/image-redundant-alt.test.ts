import { describe, expect, it } from "vitest";
import { imageRedundantAlt } from "./image-redundant-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/image-redundant-alt";

describe(RULE_ID, () => {
  it("reports the image that repeats its link text", () => {
    const [violation] = expectViolations(
      imageRedundantAlt,
      '<a href="/report">Report<img src="pdf.png" alt="Report"></a>',
      { targets: ["img"], ruleId: RULE_ID, impact: "minor", contextMatches: /\/report/ },
    );
    expect(violation.fix?.type).toBe("suggest");
  });

  it("ignores repeated text on an image hidden from assistive technology", () => {
    expectNoViolations(
      imageRedundantAlt,
      '<a href="/report">Report<img aria-hidden="true" alt="Report"></a>',
    );
  });

  it("ignores repeated text inside an aria-hidden container", () => {
    expectNoViolations(
      imageRedundantAlt,
      '<button>Save<span aria-hidden="true"><img alt="Save"></span></button>',
    );
  });

  it("ignores repeated text on an image hidden by CSS visibility", () => {
    expectNoViolations(
      imageRedundantAlt,
      '<button>Save<img style="visibility:hidden" alt="Save"></button>',
    );
  });

  it("accepts alt text that adds information to the link", () => {
    expectNoViolations(
      imageRedundantAlt,
      '<a href="/report">Report<img src="pdf.png" alt="PDF"></a>',
    );
  });

  it("accepts an empty alt attribute on a decorative image in a link", () => {
    expectNoViolations(imageRedundantAlt, '<a href="/report">Report<img src="pdf.png" alt=""></a>');
  });

  it("reports the image that repeats its button text", () => {
    expectViolations(imageRedundantAlt, '<button>Save<img src="save.png" alt="Save"></button>', {
      targets: ["img"],
    });
  });

  it("reports duplicate text even when capitalization differs", () => {
    expectViolations(
      imageRedundantAlt,
      '<a href="/report">Report<img src="pdf.png" alt="REPORT"></a>',
      { targets: ["img"] },
    );
  });

  it("ignores matching text in a noninteractive container", () => {
    expectNoViolations(imageRedundantAlt, '<div>Report<img src="pdf.png" alt="Report"></div>');
  });
});

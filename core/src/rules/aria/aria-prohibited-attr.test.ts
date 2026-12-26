import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaProhibitedAttr } from "./aria-prohibited-attr";

const RULE_ID = "aria/aria-prohibited-attr";

describe(RULE_ID, () => {
  it("reports a label on an image with role=none", () => {
    const [violation] = expectViolations(
      ariaProhibitedAttr,
      '<img role="none" aria-label="Decorative" src="bg.png">',
      { targets: ["img"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "aria-label" });
  });

  it("accepts the image without a label", () => {
    expectNoViolations(ariaProhibitedAttr, '<img role="none" src="bg.png">');
  });

  it("reports a label reference on an image with role=presentation", () => {
    const [violation] = expectViolations(
      ariaProhibitedAttr,
      '<span id="desc">Forest</span><img role="presentation" aria-labelledby="desc" src="bg.png">',
      { targets: ["img"] },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "aria-labelledby" });
  });

  it("reports aria-label on a div with an explicit generic role", () => {
    expectViolations(
      ariaProhibitedAttr,
      '<div role="generic" aria-label="Container">Content</div>',
      {
        targets: ["div"],
        impact: "serious",
      },
    );
  });

  it("accepts aria-label on a div with a group role", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<div role="group" aria-label="Container">Content</div>',
    );
  });

  it("reports aria-label on a span with an explicit generic role", () => {
    expectViolations(
      ariaProhibitedAttr,
      '<span role="generic" aria-label="Container">Content</span>',
      { targets: ["span"], impact: "serious" },
    );
  });

  it("accepts aria-label on a span with a group role", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<span role="group" aria-label="Container">Content</span>',
    );
  });

  it("AccessLint excludes aria-label on a span with an implicit generic role", () => {
    // span and i are excluded from no-name-elements to avoid false positives
    expectNoViolations(ariaProhibitedAttr, '<span aria-label="Container">Content</span>');
  });

  it("reports a prohibited label on code", () => {
    expectViolations(ariaProhibitedAttr, '<code aria-label="Code snippet">const x = 1</code>', {
      targets: ["code"],
    });
  });

  it("ignores the same prohibited label when the code is hidden", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<code aria-label="Code snippet" aria-hidden="true">const x = 1</code>',
    );
  });

  it("reports names on divs with implicit generic roles", () => {
    expectViolations(
      ariaProhibitedAttr,
      '<div id="news" aria-label="News">Today</div><div id="more" aria-labelledby="news"></div>',
      { targets: ["#news", "#more"] },
    );
  });

  it("allows a named region on a div", () => {
    expectNoViolations(ariaProhibitedAttr, '<div role="region" aria-label="News">Today</div>');
  });

  it("ignores the label on a hidden generic div", () => {
    // div without role has implicit generic role, but checking varies
    // This test ensures we don't over-report
    expectNoViolations(ariaProhibitedAttr, '<div hidden aria-label="Container">Content</div>');
  });

  it("reports a prohibited state on a status region", () => {
    const [violation] = expectViolations(
      ariaProhibitedAttr,
      '<div role="status" aria-disabled="true">Ready</div>',
      { targets: ["div"] },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "aria-disabled" });
  });

  it("accepts a disabled button with a label", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<button aria-disabled="true" aria-label="Close">X</button>',
    );
  });

  it("reports each prohibited generic attribute once", () => {
    const violations = expectViolations(
      ariaProhibitedAttr,
      '<div role="generic" aria-label="Name" aria-roledescription="Item" aria-disabled="true"></div>',
      { count: 3 },
    );
    expect(violations.map((violation) => violation.fix)).toEqual([
      { type: "remove-attribute", attribute: "aria-label" },
      { type: "remove-attribute", attribute: "aria-roledescription" },
      { type: "remove-attribute", attribute: "aria-disabled" },
    ]);
  });

  it("allows a role description on a status region", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<div role="status" aria-roledescription="Progress">Ready</div>',
    );
  });

  it("allows a description on a paragraph", () => {
    expectNoViolations(
      ariaProhibitedAttr,
      '<p aria-describedby="note">Text</p><span id="note">Note</span>',
    );
  });
});

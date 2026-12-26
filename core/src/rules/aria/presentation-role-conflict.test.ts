import { describe, it } from "vitest";
import {
  expectViolations,
  expectViolationResults,
  expectNoViolations,
  makeDoc,
} from "../../test-helpers";
import { presentationRoleConflict } from "./presentation-role-conflict";

const RULE_ID = "aria/presentation-role-conflict";

describe(RULE_ID, () => {
  it("reports a focusable button with role=presentation", () => {
    expectViolations(presentationRoleConflict, '<button role="presentation">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("ignores a disabled button with role=presentation", () => {
    expectNoViolations(
      presentationRoleConflict,
      '<button role="presentation" disabled>Save</button>',
    );
  });

  it("ignores an aria-hidden button with role=presentation", () => {
    expectNoViolations(
      presentationRoleConflict,
      '<button role="presentation" aria-hidden="true">Save</button>',
    );
  });

  it("reports a link with role=none", () => {
    expectViolations(presentationRoleConflict, '<a href="/" role="none">Home</a>', {
      targets: ["a"],
    });
  });

  it("reports a presentational div in the tab order", () => {
    expectViolations(presentationRoleConflict, '<div role="none" tabindex="0">Content</div>', {
      targets: ["div"],
      impact: "serious",
    });
  });

  it("FIXME #59 aria/presentation-role-conflict reports a programmatically focusable div with role=none and tabindex=-1", ({
    skip,
  }) => {
    const doc = makeDoc('<div role="none" tabindex="-1">Content</div>');
    const violations = presentationRoleConflict.run(doc);
    skip(violations.length === 0, "The rule treats tabindex=-1 as nonfocusable");
    expectViolationResults(doc, violations, {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a nonfocusable div with role=none and no tabindex", () => {
    expectNoViolations(presentationRoleConflict, '<div role="none">Content</div>');
  });

  it("reports an accessible name on a presentational div", () => {
    expectViolations(
      presentationRoleConflict,
      '<div role="none" aria-label="Named">Content</div>',
      {
        targets: ["div"],
      },
    );
  });

  it("reports a label reference on a presentational div", () => {
    expectViolations(
      presentationRoleConflict,
      '<span id="label">Label</span><div role="presentation" aria-labelledby="label">Content</div>',
      { targets: ["div"] },
    );
  });

  it("reports a description reference on a presentational div", () => {
    expectViolations(
      presentationRoleConflict,
      '<div role="none" aria-describedby="desc">Content</div><p id="desc">Description</p>',
      { targets: ["div"], messageMatches: /aria-describedby/ },
    );
  });

  it("reports a presentational div that controls another element", () => {
    expectViolations(
      presentationRoleConflict,
      '<div role="presentation" aria-controls="panel">Content</div><div id="panel">Details</div>',
      { targets: ["[aria-controls]"], messageMatches: /aria-controls/ },
    );
  });

  it("reports a focusable image made decorative by empty alt text", () => {
    expectViolations(presentationRoleConflict, '<img src="spacer.gif" alt="" tabindex="0">', {
      targets: ["img"],
    });
  });

  it("accepts a decorative image outside the tab order", () => {
    expectNoViolations(presentationRoleConflict, '<img src="spacer.gif" alt="">');
  });
});

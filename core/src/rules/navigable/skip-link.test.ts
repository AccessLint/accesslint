import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { skipLink } from "./skip-link";

const RULE_ID = "navigable/skip-link";

describe(RULE_ID, () => {
  // --- Pass cases ---

  it("accepts a skip link to an existing destination", () => {
    expectNoViolations(
      skipLink,
      '<a href="#routes">Skip to content</a><div id="routes">Routes</div>',
    );
  });

  it("ignores an ordinary fragment link with a missing destination", () => {
    expectNoViolations(skipLink, '<a href="#routes">Read more</a><div>Routes</div>');
  });

  it("ignores a link to the top of the page", () => {
    expectNoViolations(skipLink, '<a href="#">Skip to content</a><div>Routes</div>');
  });

  // --- Fail cases ---

  it("reports the skip link and identifies its missing destination", () => {
    expectViolations(skipLink, '<a href="#routes">Skip to content</a><div>Routes</div>', {
      targets: ["a"],
      ruleId: RULE_ID,
      impact: "moderate",
      messageMatches: /#routes/,
    });
  });

  it("recognizes a jump link with a missing destination", () => {
    expectViolations(skipLink, '<a href="#routes">Jump to content</a><div>Routes</div>', {
      targets: ["a"],
    });
  });
});

import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { landmarkUnique } from "./landmark-unique";

const RULE_ID = "landmarks/landmark-unique";

describe(RULE_ID, () => {
  it("reports the second navigation landmark with the same label", () => {
    expectViolations(
      landmarkUnique,
      '<nav aria-label="Routes">Bus</nav><nav aria-label="Routes">Rail</nav>',
      {
        targets: ["nav:nth-of-type(2)"],
        ruleId: RULE_ID,
        impact: "moderate",
        messageMatches: /routes/i,
      },
    );
  });

  it("accepts distinctly named navigation landmarks", () => {
    expectNoViolations(
      landmarkUnique,
      '<nav aria-label="Routes">Bus</nav><nav aria-label="Timetables">Rail</nav>',
    );
  });

  it("reports the second unlabelled navigation landmark with identical content", () => {
    // Navs with same text content are considered duplicates
    expectViolations(landmarkUnique, "<nav>Links</nav><nav>Links</nav>", {
      targets: ["nav:nth-of-type(2)"],
    });
  });

  it("accepts a single unlabelled navigation landmark", () => {
    expectNoViolations(landmarkUnique, "<nav>Links</nav>");
  });
});

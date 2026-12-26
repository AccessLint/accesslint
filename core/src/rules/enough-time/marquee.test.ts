import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { marquee } from "./marquee";

const RULE_ID = "enough-time/marquee";

describe(RULE_ID, () => {
  it("reports the marquee element for removal", () => {
    const [violation] = expectViolations(marquee, "<marquee>News</marquee>", {
      targets: ["marquee"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toEqual({ type: "remove-element" });
  });

  it("accepts static text in a paragraph", () => {
    expectNoViolations(marquee, "<p>News</p>");
  });

  it("reports both marquees surrounding one with aria-hidden", () => {
    expectViolations(
      marquee,
      `<marquee id="news">News</marquee>
      <marquee aria-hidden="true">Weather</marquee>
      <marquee id="sports">Sports</marquee>`,
      { targets: ["#news", "#sports"] },
    );
  });
});

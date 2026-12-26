import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { wordSpacing } from "./word-spacing";

const RULE_ID = "distinguishable/word-spacing";

describe(RULE_ID, () => {
  it("reports word spacing below 0.16em enforced with !important", () => {
    expectViolations(wordSpacing, '<p style="word-spacing: 0.15em !important">Read more</p>', {
      targets: ["p"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts word spacing at 0.16em with !important", () => {
    expectNoViolations(wordSpacing, '<p style="word-spacing: 0.16em !important">Read more</p>');
  });

  it("accepts tighter word spacing without !important", () => {
    expectNoViolations(wordSpacing, '<p style="word-spacing: 0.15em">Read more</p>');
  });

  it("reports normal word spacing enforced with !important", () => {
    expectViolations(wordSpacing, '<p style="word-spacing: normal !important">Read more</p>', {
      targets: ["p"],
    });
  });

  it("ignores a custom property ending in word-spacing", () => {
    expectNoViolations(
      wordSpacing,
      '<p style="--small-word-spacing: 0.1em !important">Read more</p>',
    );
  });
});

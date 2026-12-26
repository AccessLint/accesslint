import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { htmlHasLang } from "./html-has-lang";

const RULE_ID = "readable/html-has-lang";

describe(RULE_ID, () => {
  it("reports the document root when lang is missing", () => {
    const [violation] = expectViolations(htmlHasLang, "<html><body>Welcome</body></html>", {
      targets: ["html"],
      ruleId: RULE_ID,
      impact: "serious",
      contextMatches: /Welcome/,
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "lang" });
  });

  it("accepts a document language", () => {
    expectNoViolations(htmlHasLang, '<html lang="en"><body>Welcome</body></html>');
  });

  it("reports an empty document language", () => {
    expectViolations(htmlHasLang, '<html lang=""><body>Welcome</body></html>', {
      targets: ["html"],
    });
  });
});

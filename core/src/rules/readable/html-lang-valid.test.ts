import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { htmlLangValid } from "./html-lang-valid";

const RULE_ID = "readable/html-lang-valid";

describe(RULE_ID, () => {
  it("reports a malformed document language", () => {
    const [violation] = expectViolations(
      htmlLangValid,
      '<html lang="xyz123"><body>Welcome</body></html>',
      { targets: ["html"], ruleId: RULE_ID, impact: "serious", messageMatches: /xyz123/ },
    );
    expect(violation.fix).toMatchObject({ type: "set-attribute", attribute: "lang" });
  });

  it("accepts a primary language", () => {
    expectNoViolations(htmlLangValid, '<html lang="en"><body>Welcome</body></html>');
  });

  it("accepts a language with a region subtag", () => {
    expectNoViolations(htmlLangValid, '<html lang="en-US"><body>Welcome</body></html>');
  });

  it("leaves an empty document language to html-has-lang", () => {
    expectNoViolations(htmlLangValid, '<html lang=""><body>Welcome</body></html>');
  });
});

import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { htmlXmlLangMismatch } from "./html-xml-lang-mismatch";

const RULE_ID = "readable/html-xml-lang-mismatch";

describe(RULE_ID, () => {
  it("reports different primary languages on the document root", () => {
    const [violation] = expectViolations(
      htmlXmlLangMismatch,
      '<html lang="en" xml:lang="fr"><body></body></html>',
      { targets: ["html"], ruleId: RULE_ID, impact: "moderate" },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "xml:lang" });
  });

  it("accepts matching languages", () => {
    expectNoViolations(htmlXmlLangMismatch, '<html lang="en" xml:lang="en"><body></body></html>');
  });

  it("accepts different regions with the same primary language", () => {
    expectNoViolations(
      htmlXmlLangMismatch,
      '<html lang="en-US" xml:lang="en-GB"><body></body></html>',
    );
  });

  it("ignores a document with only lang", () => {
    expectNoViolations(htmlXmlLangMismatch, '<html lang="en"><body></body></html>');
  });

  it("ignores a document with only xml:lang", () => {
    expectNoViolations(htmlXmlLangMismatch, '<html xml:lang="fr"><body></body></html>');
  });
});

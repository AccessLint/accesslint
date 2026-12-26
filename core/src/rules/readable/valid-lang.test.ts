import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { validLang } from "./valid-lang";

const RULE_ID = "readable/valid-lang";

describe(RULE_ID, () => {
  it("reports an invalid language on a paragraph", () => {
    expectViolations(validLang, '<html lang="en"><body><p lang="zzzz">Bonjour</p></body></html>', {
      targets: ["p"],
      ruleId: RULE_ID,
      impact: "serious",
      messageMatches: /zzzz/,
    });
  });

  it("accepts a valid language different from the document language", () => {
    expectNoViolations(validLang, '<html lang="en"><body><p lang="fr">Bonjour</p></body></html>');
  });

  it("ignores an empty language on a paragraph", () => {
    expectNoViolations(validLang, '<html lang="en"><body><p lang="">Bonjour</p></body></html>');
  });

  it("reports a whitespace-only language on a paragraph", () => {
    expectViolations(validLang, '<html lang="en"><body><p lang=" ">Bonjour</p></body></html>', {
      targets: ["p"],
    });
  });

  it("ignores the invalid language on an aria-hidden paragraph", () => {
    expectNoViolations(
      validLang,
      '<html lang="en"><body><p lang="zzzz" aria-hidden="true">Bonjour</p></body></html>',
    );
  });

  it("reports an invalid language inherited by a child", () => {
    expectViolations(
      validLang,
      '<html lang="en"><body><div lang="zzzz"><span>Bonjour</span></div></body></html>',
      { targets: ["div"] },
    );
  });

  it("ignores a language overridden by the only child", () => {
    expectNoViolations(
      validLang,
      '<html lang="en"><body><div lang="zzzz"><span lang="fr">Bonjour</span></div></body></html>',
    );
  });

  it("reports an invalid language governing image alt text", () => {
    expectViolations(
      validLang,
      '<html lang="en"><body><div lang="zzzz"><img alt="photo"></div></body></html>',
      { targets: ["div"] },
    );
  });

  it("leaves the document root to html-lang-valid", () => {
    expectNoViolations(validLang, '<html lang="xyz123"><body>Welcome</body></html>');
  });
});

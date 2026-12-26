import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { readMappedFixtures, readVerifiedFixtures } from "./fixtures";

const image = {
  approved: true,
  ruleId: "23a2a8",
  ruleName: "Image has non-empty accessible name",
  testcaseId: "8006d1541dc71b93e6ec4d101a386e0043d1a521",
  testcaseTitle: "Failed Example 1",
  expected: "failed",
  url: "https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/23a2a8/8006d1541dc71b93e6ec4d101a386e0043d1a521.html",
};

describe("ACT fixture coverage", () => {
  let directory: string;

  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), "accesslint-act-"));
    mkdirSync(join(directory, "html"));
    return () => rmSync(directory, { recursive: true, force: true });
  });

  function writeIndex(testcases: unknown[]) {
    writeFileSync(join(directory, "testcases-index.json"), JSON.stringify({ testcases }));
  }

  function writeHtml(testcaseId: string, html: string) {
    writeFileSync(join(directory, "html", `${testcaseId}.html`), html);
  }

  it("expands an approved image case to both contributors without reading generated fixtures", () => {
    writeIndex([image, { ...image, approved: false }, { ...image, ruleId: "qt1vmo" }]);
    writeHtml(image.testcaseId, "<img>");
    writeFileSync(join(directory, "act-testcases.json"), "[]");

    const { fixtures, approved, mapped } = readMappedFixtures(directory);
    expect(approved).toBe(2);
    expect(mapped).toBe(1);
    expect(fixtures).toHaveLength(2);
    const expected = {
      testcaseId: image.testcaseId,
      testcaseTitle: "Failed Example 1",
      actRuleId: "23a2a8",
      actRuleName: "Image has non-empty accessible name",
      expected: "failed",
      source: image.url,
      html: "<img>",
    };
    expect(fixtures).toContainEqual({ ...expected, coreRuleId: "text-alternatives/img-alt" });
    expect(fixtures).toContainEqual({ ...expected, coreRuleId: "text-alternatives/role-img-alt" });
  });

  it("rejects a missing mapped document even when another document is available", () => {
    writeIndex([
      image,
      {
        approved: true,
        ruleId: "674b10",
        ruleName: "Role attribute has valid value",
        testcaseId: "c181f7267bf9f4fc0f9ad9e2a69c1ad7da504f4d",
        testcaseTitle: "Passed Example 1",
        expected: "passed",
        url: "https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/674b10/c181f7267bf9f4fc0f9ad9e2a69c1ad7da504f4d.html",
      },
    ]);
    writeHtml(image.testcaseId, "<img>");
    expect(() => readMappedFixtures(directory)).toThrow(/Missing .*c181f726.*\.html/);
  });

  it("rejects a manifest that omits one mapped rule even if every listed assertion passed", () => {
    writeIndex([image]);
    writeHtml(image.testcaseId, "<img>");
    const { fixtures } = readMappedFixtures(directory);
    writeFileSync(join(directory, "act-testcases.json"), JSON.stringify([fixtures[0]]));
    expect(() => readVerifiedFixtures(directory)).toThrow("ACT manifest does not match");
  });
});

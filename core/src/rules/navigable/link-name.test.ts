import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { linkName } from "./link-name";

describe("navigable/link-name", () => {
  it("reports an unnamed link and suggests adding text", () => {
    const [violation] = expectViolations(linkName, '<a href="/about"></a>', {
      targets: ["a"],
      ruleId: "navigable/link-name",
      impact: "serious",
      contextMatches: /\/about/,
    });
    expect(violation.fix?.type).toBe("add-text-content");
  });

  it("accepts a link named by text", () => {
    expectNoViolations(linkName, '<a href="/about">About</a>');
  });

  it("accepts a link named by aria-label", () => {
    expectNoViolations(linkName, '<a href="/about" aria-label="About"></a>');
  });

  it("accepts a link named by its image alternative", () => {
    expectNoViolations(linkName, '<a href="/about"><img src="logo.png" alt="About"></a>');
  });

  it("reports a link whose only text has display none", () => {
    expectViolations(linkName, '<a href="/about"><span style="display:none">Icon</span></a>', {
      targets: ["a"],
    });
  });

  it("reports a link whose only text has hidden visibility", () => {
    expectViolations(linkName, '<a href="/about"><span style="visibility:hidden">Icon</span></a>', {
      targets: ["a"],
    });
  });

  it("accepts visible link text alongside a hidden child", () => {
    expectNoViolations(
      linkName,
      '<a href="/about"><span style="display:none">Icon</span>About</a>',
    );
  });
});

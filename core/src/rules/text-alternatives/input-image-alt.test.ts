import { describe, expect, it } from "vitest";
import { inputImageAlt } from "./input-image-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/input-image-alt";

describe(RULE_ID, () => {
  it("reports an unnamed image input and suggests adding alt", () => {
    const [violation] = expectViolations(inputImageAlt, '<input type="image" src="search.png">', {
      targets: ["input"],
      ruleId: RULE_ID,
      impact: "critical",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "alt" });
  });

  it("accepts an image input named by alt text", () => {
    expectNoViolations(inputImageAlt, '<input type="image" src="search.png" alt="Search">');
  });

  it("reports both unnamed image inputs and leaves the named input alone", () => {
    expectViolations(
      inputImageAlt,
      `<input type="image" src="search.png">
      <input type="image" src="save.png" alt="Save">
      <input type="image" src="send.png" alt="">`,
      { targets: ['input[src="search.png"]', 'input[src="send.png"]'] },
    );
  });

  it("accepts an image input named by aria-label", () => {
    expectNoViolations(inputImageAlt, '<input type="image" src="search.png" aria-label="Search">');
  });

  it("accepts an image input named by aria-labelledby", () => {
    expectNoViolations(
      inputImageAlt,
      `<span id="search-label">Search</span>
      <input type="image" src="search.png" aria-labelledby="search-label">`,
    );
  });

  it("accepts an image input named by title", () => {
    expectNoViolations(inputImageAlt, '<input type="image" src="search.png" title="Search">');
  });

  it("ignores an image input hidden with aria-hidden", () => {
    expectNoViolations(inputImageAlt, '<input type="image" src="search.png" aria-hidden="true">');
  });

  it("ignores text and submit inputs", () => {
    expectNoViolations(inputImageAlt, '<input type="text"><input type="submit">');
  });
});

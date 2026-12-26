import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaCommandName } from "./aria-command-name";

const RULE_ID = "labels-and-names/aria-command-name";

describe(RULE_ID, () => {
  it("reports an unnamed button role and suggests an aria-label", () => {
    const [violation] = expectViolations(ariaCommandName, '<div role="button"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a button role named by its text", () => {
    expectNoViolations(ariaCommandName, '<div role="button">Close</div>');
  });

  it("accepts a button role named by aria-label", () => {
    expectNoViolations(ariaCommandName, '<div role="button" aria-label="Close"></div>');
  });

  it("accepts a button role named by its image's alt text", () => {
    expectNoViolations(
      ariaCommandName,
      '<div role="button"><img src="close.png" alt="Close"></div>',
    );
  });

  it("leaves native buttons and links with their own roles to their dedicated rules", () => {
    expectNoViolations(
      ariaCommandName,
      `<button role="button"></button>
      <a role="link" href="/edit"></a>`,
    );
  });

  it("reports native buttons and links used as unnamed menu items", () => {
    expectViolations(
      ariaCommandName,
      `<div role="menu">
        <button role="menuitem"></button>
        <div role="menuitem">Save</div>
        <a role="menuitem" href="/edit"></a>
      </div>`,
      { targets: ["button", "a"] },
    );
  });

  it("accepts native buttons and links used as named menu items", () => {
    expectNoViolations(
      ariaCommandName,
      `<div role="menu">
        <button role="menuitem">Open</button>
        <div role="menuitem">Save</div>
        <a role="menuitem" href="/edit">Edit</a>
      </div>`,
    );
  });
});

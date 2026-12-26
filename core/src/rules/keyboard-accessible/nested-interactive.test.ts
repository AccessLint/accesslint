import { describe, it } from "vitest";
import { makeDoc, expectViolations, expectNoViolations } from "../../test-helpers";
import { nestedInteractive } from "./nested-interactive";

const RULE_ID = "keyboard-accessible/nested-interactive";

describe(RULE_ID, () => {
  it("reports the button inside a link", () => {
    expectViolations(nestedInteractive, '<a href="/order"><button>Buy</button></a>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a link and button as siblings", () => {
    expectNoViolations(nestedInteractive, '<a href="/order">Order</a><button>Buy</button>');
  });

  it("reports the link inside a button", () => {
    expectViolations(nestedInteractive, '<button><a href="/order">Order</a></button>', {
      targets: ["a"],
    });
  });

  it("accepts an anchor without an href inside a button", () => {
    expectNoViolations(nestedInteractive, "<button><a>Order</a></button>");
  });

  it("reports a text input inside a link", () => {
    expectViolations(nestedInteractive, '<a href="/order"><input type="text"></a>', {
      targets: ["input"],
    });
  });

  it("reports an ARIA button inside a link", () => {
    expectViolations(nestedInteractive, '<a href="/order"><span role="button">Buy</span></a>', {
      targets: ["span"],
    });
  });

  it("reports a span in the tab order inside a button", () => {
    expectViolations(nestedInteractive, '<button><span tabindex="0">Buy</span></button>', {
      targets: ["span"],
    });
  });

  it("accepts the same span outside the tab order", () => {
    expectNoViolations(nestedInteractive, '<button><span tabindex="-1">Buy</span></button>');
  });

  it("ignores a disabled button inside a link", () => {
    expectNoViolations(nestedInteractive, '<a href="/order"><button disabled>Buy</button></a>');
  });

  it("ignores a hidden button inside a link", () => {
    expectNoViolations(
      nestedInteractive,
      '<a href="/order"><button aria-hidden="true">Buy</button></a>',
    );
  });

  // --- Native composite widgets: child elements belong inside their parent ---

  it("accepts direct and grouped options inside a select", () => {
    expectNoViolations(
      nestedInteractive,
      '<select><option>All</option><optgroup label="Routes"><option>Bus</option></optgroup></select>',
    );
  });

  it("accepts a summary inside details", () => {
    expectNoViolations(nestedInteractive, "<details><summary>Routes</summary><p>Bus</p></details>");
  });

  // --- ARIA composite widgets: child roles belong inside their parent ---

  it("accepts options inside a listbox", () => {
    expectNoViolations(nestedInteractive, '<div role="listbox"><div role="option">Bus</div></div>');
  });

  it("accepts tabs inside a tablist", () => {
    expectNoViolations(
      nestedInteractive,
      '<div role="tablist"><button role="tab">Profile</button></div>',
    );
  });

  it("accepts a focusable tree item inside a tree", () => {
    expectNoViolations(
      nestedInteractive,
      '<div role="tree"><div role="treeitem" tabindex="0">Routes</div></div>',
    );
  });

  // --- True violations: interactive controls wrongly nested ---

  it("reports the inner button when one button contains another", () => {
    // HTML parsers auto-close <button> before a nested <button>, so we
    // construct the invalid nesting via DOM APIs to test the rule logic.
    const doc = makeDoc("<button>Outer</button>");
    const outer = doc.querySelector("button")!;
    const inner = doc.createElement("button");
    inner.textContent = "Inner";
    outer.appendChild(inner);
    expectViolations(nestedInteractive, doc, { targets: ["button > button"] });
  });

  it("reports the select inside a link", () => {
    expectViolations(
      nestedInteractive,
      '<a href="/order"><select><option>Buy</option></select></a>',
      { targets: ["select"] },
    );
  });

  it("reports an editable span inside a button", () => {
    expectViolations(
      nestedInteractive,
      '<button><span contenteditable="true">Buy</span></button>',
      { targets: ["span"] },
    );
  });
});

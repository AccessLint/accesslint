import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { ariaRequiredParent } from "./aria-required-parent";

const RULE_ID = "adaptable/aria-required-parent";

describe(RULE_ID, () => {
  it("reports a list item with no list ancestor", () => {
    expectViolations(ariaRequiredParent, '<div><div role="listitem">Inbox</div></div>', {
      targets: ['[role="listitem"]'],
      ruleId: RULE_ID,
      impact: "critical",
      messageMatches: /\blist\b/,
    });
  });

  it("recognizes the implicit list role of a native ul", () => {
    expectNoViolations(ariaRequiredParent, '<ul><li role="listitem">Inbox</li></ul>');
  });

  it("finds the list ancestor through a wrapper", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="list"><div><div role="listitem">Inbox</div></div></div>',
    );
  });

  it("ignores a hidden list item with no list ancestor", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div><div role="listitem" aria-hidden="true">Inbox</div></div>',
    );
  });

  it("reports a tab outside a tablist", () => {
    expectViolations(ariaRequiredParent, '<div><button role="tab">Profile</button></div>', {
      targets: ['[role="tab"]'],
      messageMatches: /\btablist\b/,
    });
  });

  it("accepts a tab inside a tablist", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="tablist"><button role="tab">Profile</button></div>',
    );
  });

  it("accepts a menu item nested in its menu", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="menu"><button id="save" role="menuitem">Save</button></div>',
    );
  });

  it("reports a menu item outside a menu that does not own it", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="menu"></div><button id="save" role="menuitem">Save</button>',
      { targets: ["#save"], impact: "critical" },
    );
  });

  it("accepts a menu item linked to its menu by aria-owns", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="menu" aria-owns="save"></div><button id="save" role="menuitem">Save</button>',
    );
  });

  it("accepts each menu item in a space-separated list of owned IDs", () => {
    expectNoViolations(
      ariaRequiredParent,
      `<div role="menu" aria-owns="open save"></div>
      <button id="open" role="menuitem">Open</button>
      <button id="save" role="menuitem">Save</button>`,
    );
  });

  it("reports a menu item linked by aria-controls instead of aria-owns", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="menu" aria-controls="save"></div><button id="save" role="menuitem">Save</button>',
      { targets: ["#save"], impact: "critical" },
    );
  });

  it("reports a menu item whose owner lacks a required parent role", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="list" aria-owns="save"></div><button id="save" role="menuitem">Save</button>',
      { targets: ["#save"], impact: "critical" },
    );
  });

  it("reports a menu item whose owning menu is hidden", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="menu" hidden aria-owns="save"></div><button id="save" role="menuitem">Save</button>',
      { targets: ["#save"], impact: "critical" },
    );
  });

  it("accepts an option in a listbox", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="listbox"><div role="option">Daily</div></div>',
    );
  });

  it("reports a table cell outside a row", () => {
    expectViolations(ariaRequiredParent, '<div role="table"><div role="cell">Inbox</div></div>', {
      targets: ['[role="cell"]'],
      messageMatches: /\brow\b/,
    });
  });

  it("accepts a table row containing a cell", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="table"><div role="row"><div role="cell">Inbox</div></div></div>',
    );
  });

  it("reports a column header outside a grid row", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="grid"><div role="columnheader">Folder</div></div>',
      { targets: ['[role="columnheader"]'], messageMatches: /\brow\b/ },
    );
  });

  it("reports a row header outside a table row", () => {
    expectViolations(
      ariaRequiredParent,
      '<div role="table"><div role="rowheader">Inbox</div></div>',
      { targets: ['[role="rowheader"]'], messageMatches: /\brow\b/ },
    );
  });

  it("accepts a grid row containing a grid cell", () => {
    expectNoViolations(
      ariaRequiredParent,
      '<div role="grid"><div role="row"><div role="gridcell">Inbox</div></div></div>',
    );
  });
});

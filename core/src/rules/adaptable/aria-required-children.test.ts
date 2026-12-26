import { describe, expect, it } from "vitest";
import {
  expectNoViolations,
  expectViolationResults,
  expectViolations,
  makeDoc,
} from "../../test-helpers";
import { ariaRequiredChildren } from "./aria-required-children";

const RULE_ID = "adaptable/aria-required-children";

describe(RULE_ID, () => {
  it("reports a list whose child lacks a list item role", () => {
    expectViolations(ariaRequiredChildren, '<div role="list"><div>Inbox</div></div>', {
      targets: ['[role="list"]'],
      ruleId: RULE_ID,
      impact: "critical",
      messageMatches: /\blistitem\b/,
    });
  });

  it("accepts a list containing an explicit list item", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="list"><div role="listitem">Inbox</div></div>',
    );
  });

  it("recognizes the implicit list item role of a native li", () => {
    expectNoViolations(ariaRequiredChildren, '<ul role="list"><li>Inbox</li></ul>');
  });

  it("ignores an empty list", () => {
    expectNoViolations(ariaRequiredChildren, '<div role="list"></div>');
  });

  it("ignores a hidden list with an invalid child", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="list" aria-hidden="true"><div>Inbox</div></div>',
    );
  });

  it("ignores a busy list with an invalid child", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="list" aria-busy="true"><div>Inbox</div></div>',
    );
  });

  it("reports an empty menu when the menu item is its sibling", () => {
    expectViolations(
      ariaRequiredChildren,
      '<div role="menu"></div><button id="save" role="menuitem">Save</button>',
      { targets: ['[role="menu"]'], messageMatches: /\bmenuitem\b/ },
    );
  });

  it("accepts a menu that owns its sibling menu item through aria-owns", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="menu" aria-owns="save"></div><button id="save" role="menuitem">Save</button>',
    );
  });

  it("accepts a menu containing a menu item", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="menu"><button id="save" role="menuitem">Save</button></div>',
    );
  });

  it("reports a tablist containing a plain button", () => {
    expectViolations(ariaRequiredChildren, '<div role="tablist"><button>Profile</button></div>', {
      targets: ['[role="tablist"]'],
      messageMatches: /\btab\b/,
    });
  });

  it("accepts a tablist containing a tab", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="tablist"><button role="tab">Profile</button></div>',
    );
  });

  it("accepts a grid containing a row with a grid cell", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="grid"><div role="row"><div role="gridcell">Inbox</div></div></div>',
    );
  });

  it("accepts a radio group containing a radio button", () => {
    expectNoViolations(
      ariaRequiredChildren,
      '<div role="radiogroup"><div role="radio" aria-checked="false">Daily</div></div>',
    );
  });

  it("FIXME #54 adaptable/aria-required-children accepts an expanded custom combobox controlling an external listbox", ({
    skip,
  }) => {
    const doc = makeDoc(
      `<div role="combobox" tabindex="0" aria-label="City" aria-expanded="true" aria-controls="cities">Paris</div>
      <div role="listbox" id="cities" aria-label="Cities"><div role="option" aria-selected="true">Paris</div></div>`,
    );
    const violations = ariaRequiredChildren.run(doc);
    if (violations.length === 1) {
      expectViolationResults(doc, violations, {
        targets: ['[role="combobox"]'],
        ruleId: RULE_ID,
        impact: "critical",
        messageMatches: /\blistbox\b/,
      });
      skip("The rule requires an owned child even when aria-controls identifies the listbox");
    }
    expect(violations).toHaveLength(0);
  });

  it("accepts a collapsed custom combobox with its popup hidden", () => {
    expectNoViolations(
      ariaRequiredChildren,
      `<div role="combobox" tabindex="0" aria-label="City" aria-expanded="false" aria-controls="cities">Paris</div>
      <div role="listbox" id="cities" aria-label="Cities" hidden><div role="option" aria-selected="true">Paris</div></div>`,
    );
  });

  it("accepts an expanded text input controlling an external listbox", () => {
    expectNoViolations(
      ariaRequiredChildren,
      `<input role="combobox" aria-label="City" aria-expanded="true" aria-controls="cities" value="Pa">
      <div role="listbox" id="cities" aria-label="Cities"><div role="option">Paris</div></div>`,
    );
  });

  it("reports the controlled listbox when its child lacks the option role", () => {
    expectViolations(
      ariaRequiredChildren,
      `<input role="combobox" aria-label="City" aria-expanded="true" aria-controls="cities" value="Pa">
      <div role="listbox" id="cities" aria-label="Cities"><div>Paris</div></div>`,
      { targets: ["#cities"], impact: "critical", messageMatches: /\boption\b/ },
    );
  });
});

import { describe, it, expect } from "vitest";
import { ariaRequiredAttr } from "./aria-required-attr";
import { expectViolations, expectNoViolations, makeDoc } from "../../test-helpers";

const RULE_ID = "aria/aria-required-attr";

describe(RULE_ID, () => {
  it("reports a custom switch without a checked state", () => {
    const [violation] = expectViolations(
      ariaRequiredAttr,
      '<div role="switch">Notifications</div>',
      {
        targets: ["div"],
        ruleId: RULE_ID,
        impact: "critical",
        messageMatches: /aria-checked/,
      },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-checked" });
  });

  it("accepts an explicit unchecked state on a custom switch", () => {
    expectNoViolations(
      ariaRequiredAttr,
      '<div role="switch" aria-checked="false">Notifications</div>',
    );
  });

  it("reports a text input used as a switch without a checked state", () => {
    expectViolations(ariaRequiredAttr, '<input type="text" role="switch">', {
      targets: ["input"],
      messageMatches: /aria-checked/,
    });
  });

  it("accepts an unchecked native checkbox used as a switch", () => {
    expectNoViolations(ariaRequiredAttr, '<input type="checkbox" role="switch">');
  });

  it("accepts a checked native checkbox used as a switch", () => {
    expectNoViolations(ariaRequiredAttr, '<input type="checkbox" role="switch" checked>');
  });

  it("accepts a native switch checked through its DOM property", () => {
    const doc = makeDoc('<input type="checkbox" role="switch">');
    doc.querySelector("input")!.checked = true;
    expectNoViolations(ariaRequiredAttr, doc);
  });

  it("accepts a native radio button's state for a radio menu item", () => {
    expectNoViolations(ariaRequiredAttr, '<input type="radio" role="menuitemradio">');
  });

  it("reports a custom checkbox without a checked state", () => {
    expectViolations(ariaRequiredAttr, '<div role="checkbox">Subscribe</div>', {
      targets: ["div"],
      messageMatches: /aria-checked/,
    });
  });

  it("accepts an explicit unchecked state on a custom checkbox", () => {
    expectNoViolations(
      ariaRequiredAttr,
      '<div role="checkbox" aria-checked="false">Subscribe</div>',
    );
  });

  it("reports a slider without a current value", () => {
    expectViolations(
      ariaRequiredAttr,
      '<div role="slider" tabindex="0" aria-label="Quantity"></div>',
      {
        targets: ['[role="slider"]'],
        impact: "critical",
        messageMatches: /aria-valuenow/,
      },
    );
  });

  it("accepts an empty spinbutton without a current value", () => {
    expectNoViolations(
      ariaRequiredAttr,
      '<div role="spinbutton" tabindex="0" aria-label="Quantity"></div>',
    );
  });

  it("accepts a spinbutton with a current value", () => {
    expectNoViolations(
      ariaRequiredAttr,
      '<div role="spinbutton" tabindex="0" aria-label="Quantity" aria-valuenow="3"></div>',
    );
  });

  it("accepts a range input's native slider value", () => {
    expectNoViolations(ariaRequiredAttr, '<input type="range" role="slider">');
  });

  it("accepts a meter's native value", () => {
    expectNoViolations(ariaRequiredAttr, '<meter role="meter" value="0.5"></meter>');
  });

  it("reports a focusable separator without a current value", () => {
    expectViolations(ariaRequiredAttr, '<div role="separator" tabindex="0"></div>', {
      targets: ["div"],
      messageMatches: /aria-valuenow/,
    });
  });

  it("accepts a non-focusable separator without a current value", () => {
    expectNoViolations(ariaRequiredAttr, '<div role="separator"></div>');
  });

  it("reports a custom heading without a level", () => {
    expectViolations(ariaRequiredAttr, '<div role="heading">News</div>', {
      targets: ["div"],
      messageMatches: /aria-level/,
    });
  });

  it("accepts a native heading's implicit level", () => {
    expectNoViolations(ariaRequiredAttr, '<h2 role="heading">News</h2>');
  });

  it("reports a scrollbar missing only its value", () => {
    expectViolations(
      ariaRequiredAttr,
      '<div role="scrollbar" aria-controls="panel"></div><div id="panel">News</div>',
      { targets: ['[role="scrollbar"]'], messageMatches: /aria-valuenow/ },
    );
  });

  it("reports a scrollbar missing only its controlled element reference", () => {
    expectViolations(
      ariaRequiredAttr,
      '<div role="scrollbar" aria-valuenow="50"></div><div id="panel">News</div>',
      { targets: ['[role="scrollbar"]'], messageMatches: /aria-controls/ },
    );
  });

  it("accepts a scrollbar with its value and controlled element reference", () => {
    expectNoViolations(
      ariaRequiredAttr,
      '<div role="scrollbar" aria-controls="panel" aria-valuenow="50"></div><div id="panel">News</div>',
    );
  });

  it("accepts a combobox with both the expanded state and a popup reference", () => {
    expectNoViolations(
      ariaRequiredAttr,
      `<div role="combobox" tabindex="0" aria-label="City" aria-expanded="true" aria-controls="cities">Paris</div>
      <div role="listbox" id="cities" aria-label="Cities"><div role="option" aria-selected="true">Paris</div></div>`,
    );
  });

  it("reports a combobox missing only its expanded state", () => {
    expectViolations(
      ariaRequiredAttr,
      `<div role="combobox" tabindex="0" aria-label="City" aria-controls="cities">Paris</div>
      <div role="listbox" id="cities" aria-label="Cities"><div role="option" aria-selected="true">Paris</div></div>`,
      { targets: ['[role="combobox"]'], impact: "critical", messageMatches: /aria-expanded/ },
    );
  });

  it("reports an expanded combobox missing aria-controls", () => {
    const [violation] = expectViolations(
      ariaRequiredAttr,
      `<div role="combobox" tabindex="0" aria-label="City" aria-expanded="true">Paris</div>
      <div role="listbox" id="cities" aria-label="Cities"><div role="option" aria-selected="true">Paris</div></div>`,
      { targets: ['[role="combobox"]'], impact: "critical", messageMatches: /aria-controls/ },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-controls" });
  });
});

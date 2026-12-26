import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaHiddenFocus } from "./aria-hidden-focus";

const RULE_ID = "aria/aria-hidden-focus";

describe(RULE_ID, () => {
  it("reports a button inside an aria-hidden region", () => {
    expectViolations(ariaHiddenFocus, '<div aria-hidden="true"><button>Save</button></div>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts the button when its region is available to assistive technology", () => {
    expectNoViolations(ariaHiddenFocus, '<div aria-hidden="false"><button>Save</button></div>');
  });

  it("ignores a button removed from the tab order", () => {
    expectNoViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><button tabindex="-1">Save</button></div>',
    );
  });

  it("reports only the tab stop when hidden buttons have different tabindex values", () => {
    expectViolations(
      ariaHiddenFocus,
      `<div aria-hidden="true">
        <button tabindex="-2">Previous</button>
        <button tabindex="-1">Next</button>
        <button tabindex="0" id="save">Save</button>
      </div>`,
      { targets: ["#save"] },
    );
  });

  it("ignores a disabled button", () => {
    expectNoViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><button disabled>Save</button></div>',
    );
  });

  it("ignores a button inside a collapsed region", () => {
    expectNoViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true" style="display:none"><button>Save</button></div>',
    );
  });

  it("reports the link and text field but leaves the hidden input alone", () => {
    expectViolations(
      ariaHiddenFocus,
      `<div aria-hidden="true">
        <a href="/page">Link</a>
        <input type="hidden" name="token">
        <input type="text" name="user">
      </div>`,
      { targets: ["a", 'input[type="text"]'] },
    );
  });

  it("ignores plain text in an aria-hidden region", () => {
    expectNoViolations(ariaHiddenFocus, '<div aria-hidden="true"><span>Label</span></div>');
  });

  it("reports a span with zero tabindex", () => {
    expectViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><span tabindex="0">Label</span></div>',
      {
        targets: ["span"],
        contextMatches: /tabindex="0"/,
      },
    );
  });

  it("reports a span with positive tabindex", () => {
    expectViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><span tabindex="1">Label</span></div>',
      {
        targets: ["span"],
        contextMatches: /tabindex="1"/,
      },
    );
  });

  it("reports a button that is itself aria-hidden", () => {
    expectViolations(ariaHiddenFocus, '<button aria-hidden="true">Save</button>', {
      targets: ["button"],
    });
  });

  it("reports a button once through a wrapper inside a hidden region", () => {
    expectViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><div><button>Save</button></div></div>',
      { targets: ["button"], impact: "serious" },
    );
  });

  it("reports a button once inside two aria-hidden regions", () => {
    expectViolations(
      ariaHiddenFocus,
      '<div aria-hidden="true"><div aria-hidden="true"><button>Save</button></div></div>',
      { targets: ["button"], impact: "serious" },
    );
  });

  it("reports distinct buttons in nested aria-hidden regions", () => {
    expectViolations(
      ariaHiddenFocus,
      `<div aria-hidden="true">
        <button id="cancel">Cancel</button>
        <div aria-hidden="true"><button id="save">Save</button></div>
      </div>`,
      { targets: ["#cancel", "#save"], impact: "serious" },
    );
  });
});

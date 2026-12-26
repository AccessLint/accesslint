import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { focusVisible } from "./focus-visible";

const RULE_ID = "keyboard-accessible/focus-visible";

describe(RULE_ID, () => {
  it("reports a button with its outline removed", () => {
    expectViolations(focusVisible, '<button style="outline:none">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts the default button outline", () => {
    expectNoViolations(focusVisible, "<button>Save</button>");
  });

  it("ignores a disabled button even when it has tabindex=0", () => {
    expectNoViolations(
      focusVisible,
      '<button disabled tabindex="0" style="outline:none">Save</button>',
    );
  });

  it("keeps the first legend's button in the tab order inside a disabled fieldset", () => {
    expectViolations(
      focusVisible,
      `<fieldset disabled>
        <legend><button id="edit" style="outline:none">Edit</button></legend>
        <button style="outline:none">Save</button>
      </fieldset>`,
      { targets: ["#edit"] },
    );
  });

  it("checks a button that remains in the tab order with aria-disabled", () => {
    expectViolations(
      focusVisible,
      '<button aria-disabled="true" tabindex="0" style="outline:none">Save</button>',
      { targets: ["button"] },
    );
  });

  it("reports a removed outline when the border is also removed", () => {
    expectViolations(focusVisible, '<button style="outline:none; border:none">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("reports a removed outline when the shadow is also removed", () => {
    expectViolations(focusVisible, '<button style="outline:none; box-shadow:none">Save</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("applies the focus rule only to the button matched by its selector list", () => {
    expectViolations(
      focusVisible,
      `<style>a:focus, .save:focus-visible { box-shadow:0 0 0 3px blue }</style>
      <button class="save" style="outline:0">Save</button>
      <button id="cancel" style="outline:0">Cancel</button>`,
      { targets: ["#cancel"] },
    );
  });

  it("ignores a shadow declared only for printing", () => {
    expectViolations(
      focusVisible,
      `<style>@media print { button:focus { box-shadow:0 0 0 3px blue } }</style>
      <button style="outline:none">Save</button>`,
      { targets: ["button"] },
    );
  });

  it("reports a removed outline when the focus shadow is transparent", () => {
    expectViolations(
      focusVisible,
      `<style>button:focus-visible { box-shadow:0 0 0 3px transparent }</style>
      <button style="outline:none">Save</button>`,
      { targets: ["button"] },
    );
  });

  it("ignores a hidden button with its outline removed", () => {
    expectNoViolations(
      focusVisible,
      '<button style="outline:none" aria-hidden="true">Save</button>',
    );
  });
});

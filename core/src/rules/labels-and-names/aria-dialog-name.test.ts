import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaDialogName } from "./aria-dialog-name";

const RULE_ID = "labels-and-names/aria-dialog-name";

describe(RULE_ID, () => {
  it("reports an unnamed dialog", () => {
    const [violation] = expectViolations(ariaDialogName, '<div role="dialog"></div>', {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "aria-label" });
  });

  it("accepts a dialog named by aria-label", () => {
    expectNoViolations(ariaDialogName, '<div role="dialog" aria-label="Settings"></div>');
  });

  it("accepts a dialog named by an external heading", () => {
    expectNoViolations(
      ariaDialogName,
      '<h2 id="title">Settings</h2><div role="dialog" aria-labelledby="title"></div>',
    );
  });

  it("reports an unnamed alert dialog", () => {
    expectViolations(ariaDialogName, '<div role="alertdialog"></div>', { targets: ["div"] });
  });

  it("reports an unnamed native dialog", () => {
    expectViolations(ariaDialogName, "<dialog open></dialog>", { targets: ["dialog"] });
  });

  it("accepts a named native dialog", () => {
    expectNoViolations(ariaDialogName, '<dialog open aria-label="Settings"></dialog>');
  });

  it("reports dialogs with only body text or a broken heading reference", () => {
    expectViolations(
      ariaDialogName,
      `<div id="country" role="dialog">Choose your country</div>
       <div id="newsletter" role="dialog" aria-labelledby="#heading">
         <h2 id="heading">Newsletter</h2>
       </div>
       <div id="warning" role="alertdialog"><button>Continue</button></div>
       <dialog open><h2>Settings</h2></dialog>`,
      { targets: ["#country", "#newsletter", "#warning", "dialog"] },
    );
  });

  it("accepts a referenced heading or title and skips hidden dialogs", () => {
    expectNoViolations(
      ariaDialogName,
      `<div role="dialog" aria-labelledby="heading"><h2 id="heading">Newsletter</h2></div>
       <dialog open title="Settings">Choose your preferences</dialog>
       <div role="alertdialog" hidden>Continue?</div>
       <div role="dialog" style="visibility:hidden">Enter a code</div>`,
    );
  });
});

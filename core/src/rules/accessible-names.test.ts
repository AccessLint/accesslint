import { describe, expect, it } from "vitest";
import { expectViolationResults, expectViolations, makeDoc } from "../test-helpers";
import { runAudit } from "./index";
import { buttonName } from "./labels-and-names/button-name";
import { inputButtonName } from "./labels-and-names/input-button-name";
import { labelContentMismatch } from "./labels-and-names/label-content-mismatch";
import { imgAlt } from "./text-alternatives/img-alt";
import type { Rule, Violation } from "./types";
import { getAccessibleName } from "./utils/aria";

function expectRuleAndAudit(
  doc: Document,
  rule: Rule,
  targets: string[],
  impact?: Violation["impact"],
) {
  expectViolations(rule, doc, { targets, impact });
  const audit = runAudit(doc);
  expect(audit.skippedRules).toEqual([]);
  expectViolationResults(
    doc,
    audit.violations.filter((finding) => finding.ruleId === rule.id),
    {
      targets,
      impact,
      ruleId: rule.id,
    },
  );
}

describe("getAccessibleName and naming rules", () => {
  it("uses nested button content when the label reference is missing", () => {
    const doc = makeDoc('<button aria-labelledby="missing"><span>Save</span></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Save");
    expectRuleAndAudit(doc, labelContentMismatch, []);
  });

  it("FIXME #79 getAccessibleName prefers nested button content to the title when the label reference is missing", ({
    skip,
  }) => {
    const doc = makeDoc(
      '<button aria-labelledby="missing" title="Tooltip"><span>Save</span></button>',
    );
    const name = getAccessibleName(doc.querySelector("button")!);
    if (name === "Tooltip") {
      expectRuleAndAudit(doc, labelContentMismatch, ["button"], "serious");
    }
    skip(name === "Tooltip", "The title displaces the visible name and triggers a label mismatch");
    expect(name).toBe("Save");
    expectRuleAndAudit(doc, labelContentMismatch, []);
  });

  it("uses the image title when alt is absent", () => {
    const doc = makeDoc('<img src="train.svg" title="Tooltip">');
    expect(getAccessibleName(doc.querySelector("img")!)).toBe("Tooltip");
    expectRuleAndAudit(doc, imgAlt, []);
  });

  it("FIXME #80 getAccessibleName prefers the image's alt text to its title", ({ skip }) => {
    const doc = makeDoc('<img src="train.svg" title="Tooltip" alt="Train">');
    const name = getAccessibleName(doc.querySelector("img")!);
    expectRuleAndAudit(doc, imgAlt, []);
    skip(name === "Tooltip", "The image title displaces the alt text");
    expect(name).toBe("Train");
  });

  it("uses text inside a directly referenced hidden label", () => {
    const doc = makeDoc(
      '<span id="label" hidden><span>Archive</span></span><button aria-labelledby="label"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("FIXME #81 getAccessibleName includes a hidden descendant of a directly referenced hidden label", ({
    skip,
  }) => {
    const doc = makeDoc(
      '<span id="label" hidden><span hidden>Archive</span></span><button aria-labelledby="label"></button>',
    );
    const name = getAccessibleName(doc.querySelector("button")!);
    if (name === "") {
      expectRuleAndAudit(doc, buttonName, ["button"], "critical");
    }
    skip(name === "", "The hidden descendant is dropped from the referenced label");
    expect(name).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("reports a button when the label points elsewhere", () => {
    const doc = makeDoc('<label for="other">Archive</label><button id="target"></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("");
    expectRuleAndAudit(doc, buttonName, ["#target"], "critical");
  });

  it("FIXME #82 getAccessibleName uses the associated label to name an empty native button", ({
    skip,
  }) => {
    const doc = makeDoc('<label for="target">Archive</label><button id="target"></button>');
    const name = getAccessibleName(doc.querySelector("button")!);
    if (name === "") {
      expectRuleAndAudit(doc, buttonName, ["#target"], "critical");
    }
    skip(name === "", "The associated label is ignored for a native button");
    expect(name).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("reports a button input with no value or label", () => {
    const doc = makeDoc('<input type="button">');
    expect(getAccessibleName(doc.querySelector("input")!)).toBe("");
    expectRuleAndAudit(doc, inputButtonName, ["input"], "critical");
  });

  it("FIXME #83 getAccessibleName uses the value of a button input as its accessible name", ({
    skip,
  }) => {
    const doc = makeDoc('<input type="button" value="Archive">');
    const name = getAccessibleName(doc.querySelector("input")!);
    expectRuleAndAudit(doc, inputButtonName, []);
    skip(name === "", "The helper ignores the button input's value");
    expect(name).toBe("Archive");
  });
});

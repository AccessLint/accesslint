import { describe, expect, it } from "vitest";
import {
  completeChunkedAudit,
  expectViolationResults,
  expectViolations,
  makeDoc,
} from "../test-helpers";
import { createChunkedAudit, runAudit } from "./index";
import { buttonName } from "./labels-and-names/button-name";
import { inputButtonName } from "./labels-and-names/input-button-name";
import { labelContentMismatch } from "./labels-and-names/label-content-mismatch";
import { imgAlt } from "./text-alternatives/img-alt";
import { roleImgAlt } from "./text-alternatives/role-img-alt";
import type { AuditResult, Rule, Violation } from "./types";
import { getAccessibleName } from "./utils/aria";

function expectRuleAndAudit(
  doc: Document,
  rule: Rule,
  targets: string[],
  impact?: Violation["impact"],
) {
  expectViolations(rule, doc, { targets, impact });
  const expectResults = (audit: Pick<AuditResult, "violations" | "skippedRules">) => {
    expect(audit.skippedRules).toEqual([]);
    expectViolationResults(
      doc,
      audit.violations.filter((finding) => finding.ruleId === rule.id),
      { targets, impact, ruleId: rule.id },
    );
  };
  expectResults(runAudit(doc));
  expectResults(completeChunkedAudit(createChunkedAudit(doc)));
}

describe("getAccessibleName and naming rules", () => {
  it("uses nested button content when the label reference is missing", () => {
    const doc = makeDoc('<button aria-labelledby="missing"><span>Save</span></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Save");
    expectRuleAndAudit(doc, labelContentMismatch, []);
  });

  it("prefers nested button content to the title when the label reference is missing", () => {
    const doc = makeDoc(
      '<button aria-labelledby="missing" title="Tooltip"><span>Save</span></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Save");
    expectRuleAndAudit(doc, labelContentMismatch, []);
  });

  it("uses the image title when alt is absent", () => {
    const doc = makeDoc('<img src="train.svg" title="Tooltip">');
    expect(getAccessibleName(doc.querySelector("img")!)).toBe("Tooltip");
    expectRuleAndAudit(doc, imgAlt, []);
  });

  it("prefers the image's alt text to its title", () => {
    const doc = makeDoc('<img src="train.svg" title="Tooltip" alt="Train">');
    expect(getAccessibleName(doc.querySelector("img")!)).toBe("Train");
    expectRuleAndAudit(doc, imgAlt, []);
  });

  it("prefers an explicit ARIA name to the image's alt and title", () => {
    const doc = makeDoc(
      '<img src="train.svg" title="Tooltip" alt="Train" aria-label="Express train">',
    );
    expect(getAccessibleName(doc.querySelector("img")!)).toBe("Express train");
    expectRuleAndAudit(doc, imgAlt, []);
  });

  it("keeps an unnamed image role's descendant text out of its button's name", () => {
    const doc = makeDoc('<button><span role="img">Three stars</span></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("");
    expectRuleAndAudit(doc, buttonName, ["button"], "critical");
    expectRuleAndAudit(doc, roleImgAlt, ["span"], "serious");
  });

  it("uses an image role's explicit label to name its button", () => {
    const doc = makeDoc('<button><span role="img" aria-label="Rate">Three stars</span></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Rate");
    expectRuleAndAudit(doc, buttonName, []);
    expectRuleAndAudit(doc, roleImgAlt, []);
  });

  it("uses text inside a directly referenced hidden label", () => {
    const doc = makeDoc(
      '<span id="label" hidden><span>Archive</span></span><button aria-labelledby="label"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("includes a hidden descendant of a directly referenced hidden label", () => {
    const doc = makeDoc(
      '<span id="label" hidden><span hidden>Archive</span></span><button aria-labelledby="label"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("excludes a hidden descendant of a visible referenced label", () => {
    const doc = makeDoc(
      '<span id="label"><span hidden>Archive</span></span><button aria-labelledby="label"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("");
    expectRuleAndAudit(doc, buttonName, ["button"], "critical");
  });

  it("uses the explicit label on a self-reference and keeps other resolved names in order", () => {
    const doc = makeDoc(
      '<span id="file">Report</span><button id="edit" aria-label="Edit" aria-labelledby="edit missing file"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Edit Report");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("uses the referenced text without following a cycle back to the button", () => {
    const doc = makeDoc(
      '<span id="label" aria-labelledby="target">Archive</span><button id="target" aria-labelledby="label" aria-label="Save"></button>',
    );
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("reports a button when the label points elsewhere", () => {
    const doc = makeDoc('<label for="other">Archive</label><button id="target"></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("");
    expectRuleAndAudit(doc, buttonName, ["#target"], "critical");
  });

  it("uses the associated label to name an empty native button", () => {
    const doc = makeDoc('<label for="target">Archive</label><button id="target"></button>');
    expect(getAccessibleName(doc.querySelector("button")!)).toBe("Archive");
    expectRuleAndAudit(doc, buttonName, []);
  });

  it("reports a button input with no value or label", () => {
    const doc = makeDoc('<input type="button">');
    expect(getAccessibleName(doc.querySelector("input")!)).toBe("");
    expectRuleAndAudit(doc, inputButtonName, ["input"], "critical");
  });

  it("uses the value of a button input as its accessible name", () => {
    const doc = makeDoc('<input type="button" value="Archive">');
    expect(getAccessibleName(doc.querySelector("input")!)).toBe("Archive");
    expectRuleAndAudit(doc, inputButtonName, []);
  });

  it("keeps a text input's value separate from its accessible name", () => {
    const doc = makeDoc('<input type="text" value="Archive">');
    expect(getAccessibleName(doc.querySelector("input")!)).toBe("");
  });

  it("keeps an image input's associated label ahead of its alt text", () => {
    const doc = makeDoc(
      '<label for="search">Search</label><input id="search" type="image" alt="Find" src="search.svg">',
    );
    expect(getAccessibleName(doc.querySelector("input")!)).toBe("Search");
  });
});

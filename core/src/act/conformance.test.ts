import { describe, expect, it } from "vitest";
import { version } from "../metadata";
import { evaluateConformance } from "./conformance";
import { generateEarlReport, type FixtureEntry } from "./earl-report";

function roleCase(testcaseId: string, expected: FixtureEntry["expected"]): FixtureEntry {
  return {
    actRuleId: "674b10",
    actRuleName: "Role attribute has valid value",
    coreRuleId: "aria/aria-roles",
    testcaseId,
    testcaseTitle: testcaseId,
    source: `https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/674b10/${testcaseId}.html`,
    expected,
    html: "<div></div>",
  };
}

describe("ACT conformance", () => {
  it("rejects an empty report", () => {
    const fixture = roleCase("valid", "passed");
    expect(() => evaluateConformance([fixture], generateEarlReport([], version))).toThrow(
      "No EARL assertions",
    );
  });

  it("requires a result for each mapped core rule even when the source is shared", () => {
    const native: FixtureEntry = {
      actRuleId: "23a2a8",
      actRuleName: "Image has non-empty accessible name",
      coreRuleId: "text-alternatives/img-alt",
      testcaseId: "8006d1541dc71b93e6ec4d101a386e0043d1a521",
      testcaseTitle: "Failed Example 1",
      source:
        "https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/23a2a8/8006d1541dc71b93e6ec4d101a386e0043d1a521.html",
      expected: "failed",
      html: "<img>",
    };
    const explicit = { ...native, coreRuleId: "text-alternatives/role-img-alt" };
    const report = generateEarlReport([{ ...native, actual: "failed" }], version);
    expect(() => evaluateConformance([native, explicit], report)).toThrow(
      /Missing 1 .*role-img-alt/,
    );
  });

  it("rejects a foreign ACT requirement with the right subject", () => {
    const fixture = roleCase("shared", "passed");
    const report = generateEarlReport(
      [{ ...fixture, actRuleId: "5f99a7", actual: "passed" }],
      version,
    );
    expect(() => evaluateConformance([fixture], report)).toThrow(
      /Unexpected EARL assertion.*5f99a7/,
    );
  });

  it("fails at three correct results out of four", () => {
    const first = roleCase("one", "passed");
    const second = roleCase("two", "passed");
    const third = roleCase("three", "passed");
    const missed = roleCase("four", "failed");
    const report = generateEarlReport(
      [
        { ...first, actual: "passed" },
        { ...second, actual: "passed" },
        { ...third, actual: "passed" },
        { ...missed, actual: "passed" },
      ],
      version,
    );
    expect(evaluateConformance([first, second, third, missed], report)).toMatchObject([
      { rate: 0.75, meetsThreshold: false },
    ]);
  });

  it("rejects a repeated success that would raise three out of four to 80%", () => {
    const first = roleCase("one", "passed");
    const second = roleCase("two", "passed");
    const third = roleCase("three", "passed");
    const missed = roleCase("four", "failed");
    const report = generateEarlReport(
      [
        { ...first, actual: "passed" },
        { ...second, actual: "passed" },
        { ...third, actual: "passed" },
        { ...missed, actual: "passed" },
        { ...first, actual: "passed" },
      ],
      version,
    );
    expect(() => evaluateConformance([first, second, third, missed], report)).toThrow(
      "Duplicate EARL assertion",
    );
  });

  it("accepts four out of five evaluated cases after excluding an external stylesheet", () => {
    const first = roleCase("one", "passed");
    const second = roleCase("two", "inapplicable");
    const third = roleCase("three", "passed");
    const missed = roleCase("four", "failed");
    const detected = roleCase("five", "failed");
    const excluded = {
      ...roleCase("external", "failed"),
      html: '<link rel="stylesheet" href="/styles.css">',
    };
    const report = generateEarlReport(
      [
        { ...first, actual: "passed" },
        { ...second, actual: "passed" },
        { ...third, actual: "inapplicable" },
        { ...missed, actual: "passed" },
        { ...detected, actual: "failed" },
        { ...excluded, actual: "cantTell", info: "external stylesheet" },
      ],
      version,
    );
    expect(
      evaluateConformance([first, second, third, missed, detected, excluded], report),
    ).toMatchObject([
      { rate: 0.8, evaluated: 5, passed: 4, failed: 1, exchanged: 2, meetsThreshold: true },
    ]);
  });

  it("rejects a core rule with only legitimate exclusions even when another rule passes", () => {
    const clean = roleCase("clean", "passed");
    const excluded = {
      ...roleCase("external", "failed"),
      coreRuleId: "keyboard-accessible/focus-visible",
      html: '<link rel="stylesheet" href="/styles.css">',
    };
    const report = generateEarlReport(
      [
        { ...clean, actual: "passed" },
        { ...excluded, actual: "cantTell", info: "external stylesheet" },
      ],
      version,
    );
    expect(() => evaluateConformance([clean, excluded], report)).toThrow(
      /No evaluated ACT cases.*focus-visible/,
    );
  });

  it("does not excuse a timeout on a fixture with an external stylesheet", () => {
    const external = {
      ...roleCase("external", "passed"),
      html: '<link rel="stylesheet" href="/styles.css">',
    };
    const report = generateEarlReport(
      [{ ...external, actual: "cantTell", info: "timedOut" }],
      version,
    );
    expect(() => evaluateConformance([external], report)).toThrow(/Unexpected cantTell.*timedOut/);
  });
});

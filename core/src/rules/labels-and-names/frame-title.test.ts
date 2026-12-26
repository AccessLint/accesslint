import { describe, expect, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { frameTitle } from "./frame-title";

const RULE_ID = "labels-and-names/frame-title";

describe(RULE_ID, () => {
  it("reports an unnamed frame and suggests adding a title", () => {
    const [violation] = expectViolations(frameTitle, '<iframe src="about:blank"></iframe>', {
      targets: ["iframe"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "title" });
  });

  it("accepts a frame named by its title", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" title="Video player"></iframe>');
  });

  it("reports only the frame with an empty title", () => {
    expectViolations(
      frameTitle,
      `<iframe srcdoc="Video" title="Video player"></iframe>
      <iframe srcdoc="Chat" title=""></iframe>`,
      { targets: ['iframe[srcdoc="Chat"]'] },
    );
  });

  it("accepts a frame named by aria-label", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" aria-label="Video player"></iframe>');
  });

  it("accepts a frame named by aria-labelledby", () => {
    expectNoViolations(
      frameTitle,
      `<span id="label">Video player</span>
      <iframe src="about:blank" aria-labelledby="label"></iframe>`,
    );
  });

  it("ignores an unnamed frame hidden with aria-hidden", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" aria-hidden="true"></iframe>');
  });

  it("ignores an unnamed frame hidden with visibility", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" style="visibility:hidden"></iframe>');
  });

  it("ignores an unnamed frame hidden with display", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" style="display:none"></iframe>');
  });

  it("ignores a zero-sized frame", () => {
    expectNoViolations(frameTitle, '<iframe src="about:blank" width="0" height="0"></iframe>');
  });
});

import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations, makeDoc } from "../../test-helpers";
import { scrollableRegion } from "./scrollable-region";

const RULE_ID = "keyboard-accessible/scrollable-region";

function mockScrollable(region: Element, scrollHeight: number) {
  Object.defineProperties(region, {
    clientHeight: { value: 100 },
    scrollHeight: { value: scrollHeight },
  });
}

describe(RULE_ID, () => {
  it("ignores a region when the DOM provides no scroll metrics", () => {
    // No mockScrollable call — default DOM properties remain 0
    const doc = makeDoc('<div style="overflow-y: auto" tabindex="-1">Recent activity</div>');
    const region = doc.querySelector("div")!;
    expect(getComputedStyle(region).overflowY).toBe("auto");
    expect(region.scrollHeight).toBe(0);
    expect(region.clientHeight).toBe(0);
    expectNoViolations(scrollableRegion, doc);
  });

  it("ignores ten pixels of vertical overflow under the rule's cutoff", () => {
    const doc = makeDoc('<div style="overflow-y: auto" tabindex="-1">Recent activity</div>');
    // scrollHeight - clientHeight = 10, which is < 14px threshold
    mockScrollable(doc.querySelector("div")!, 110);
    expectNoViolations(scrollableRegion, doc);
  });

  it("reports a region at the rule's fourteen-pixel vertical overflow cutoff", () => {
    const doc = makeDoc('<div style="overflow-y: auto" tabindex="-1">Recent activity</div>');
    mockScrollable(doc.querySelector("div")!, 114);
    expectViolations(scrollableRegion, doc, {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });
});

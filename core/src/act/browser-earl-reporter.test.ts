import { describe, expect, it } from "vitest";
import { finalOutcome } from "./browser-earl-reporter";

const annotations = [
  { type: "actRuleId", description: "674b10" },
  { type: "coreRuleId", description: "aria/aria-roles" },
  {
    type: "source",
    description:
      "https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases/674b10/4b0aaf07c6e9fb6ea3495dd9cecf55d47b9539b8.html",
  },
  { type: "expected", description: "failed" },
];

describe("Playwright ACT reporting", () => {
  it("uses the last attempt's observation once after a retry", () => {
    const outcome = finalOutcome({
      annotations,
      results: [
        { status: "failed", annotations: [{ type: "actual", description: "passed" }] },
        { status: "passed", annotations: [{ type: "actual", description: "failed" }] },
      ],
    });
    expect(outcome.actual).toBe("failed");
  });

  it("preserves an observed inapplicable result on an assertion mismatch", () => {
    const outcome = finalOutcome({
      annotations,
      results: [
        { status: "failed", annotations: [{ type: "actual", description: "inapplicable" }] },
      ],
    });
    expect(outcome.actual).toBe("inapplicable");
  });

  it("does not infer a verdict from assertion-like runtime error text", () => {
    const crash = {
      status: "failed" as const,
      annotations: [],
      errors: [{ message: "Expected a document" }],
    };
    const outcome = finalOutcome({ annotations, results: [crash] });
    expect(outcome.actual).toBe("cantTell");
  });
});

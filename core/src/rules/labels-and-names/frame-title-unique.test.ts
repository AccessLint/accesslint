import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { frameTitleUnique } from "./frame-title-unique";

const RULE_ID = "labels-and-names/frame-title-unique";

describe(RULE_ID, () => {
  it("reports the second frame sharing a title", () => {
    expectViolations(
      frameTitleUnique,
      `<iframe srcdoc="Video" title="Video player"></iframe>
      <iframe srcdoc="Chat" title="Video player"></iframe>`,
      { targets: ['iframe[srcdoc="Chat"]'], ruleId: RULE_ID, impact: "moderate" },
    );
  });

  it("accepts frames with distinct titles", () => {
    expectNoViolations(
      frameTitleUnique,
      `<iframe srcdoc="Video" title="Video player"></iframe>
      <iframe srcdoc="Chat" title="Chat widget"></iframe>`,
    );
  });

  it("reports every repeated title after the first and ignores unrelated frames", () => {
    expectViolations(
      frameTitleUnique,
      `<iframe srcdoc="First" title="Video"></iframe>
      <iframe srcdoc="Second" title="Video"></iframe>
      <iframe srcdoc="Chat" title="Chat widget"></iframe>
      <iframe srcdoc="Third" title="Video"></iframe>`,
      { targets: ['iframe[srcdoc="Second"]', 'iframe[srcdoc="Third"]'] },
    );
  });

  it("treats titles that differ only in case as duplicates", () => {
    expectViolations(
      frameTitleUnique,
      `<iframe srcdoc="First" title="Video"></iframe>
      <iframe srcdoc="Second" title="VIDEO"></iframe>`,
      { targets: ['iframe[srcdoc="Second"]'] },
    );
  });
});

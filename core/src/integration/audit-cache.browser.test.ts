import { describe, expect, it } from "vitest";
import { createChunkedAudit, rules, runAudit } from "../rules";
import { colorContrast } from "../rules/distinguishable/color-contrast";
import { colorContrastEnhanced } from "../rules/distinguishable/color-contrast-enhanced";
import { completeChunkedAudit } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

const contrast = [colorContrast.id, colorContrastEnhanced.id];
const options = {
  includeAAA: true,
  disabledRules: rules.map((rule) => rule.id).filter((id) => !contrast.includes(id)),
};

function expectContrastTargets(...targets: string[]) {
  const expected = contrast.flatMap((id) => targets.map((target) => [id, target]));
  const results = [
    runAudit(document, options),
    completeChunkedAudit(createChunkedAudit(document, options)),
  ];
  for (const result of results) {
    expect(result.skippedRules).toEqual([]);
    expect(result.violations.map((v) => [v.ruleId, v.element?.id])).toEqual(expected);
  }
}

describe("shared contrast calculations", () => {
  it("evaluates each descendant against the same clipping ancestor", () => {
    setContent(`
      <div style="position:relative;overflow:hidden;width:240px;height:80px;color:#bbb;background:white">
        <span id="outside" style="position:absolute;left:-500px">Clipped</span>
        <span id="inside">Visible</span>
      </div>
    `);
    expectContrastTargets("inside");
  });

  it("keeps translucent overlays local to their branch", () => {
    setContent(`
      <div style="background:black;color:white">
        <span id="overlay" style="background:rgba(255,255,255,.8)">Faded</span>
        <span id="plain">Plain</span>
      </div>
    `);
    expectContrastTargets("overlay");
  });

  it("stops at opaque backgrounds and refreshes effects between audits", () => {
    setContent(`
      <style>.tinted::before { content: ""; background: red; }</style>
      <div class="tinted" style="color:#bbb;background:white">
        <span id="transparent">Transparent</span>
        <span id="opaque" style="background:white">Opaque</span>
      </div>
    `);
    const parent = document.querySelector<HTMLElement>(".tinted")!;
    expectContrastTargets("opaque");
    parent.classList.remove("tinted");
    expectContrastTargets("transparent", "opaque");
    parent.style.filter = "blur(1px)";
    expectContrastTargets();
  });
});

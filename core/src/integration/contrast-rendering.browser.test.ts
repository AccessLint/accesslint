import { describe, expect, it } from "vitest";
import { createChunkedAudit, runAudit } from "../rules";
import { colorContrast } from "../rules/distinguishable/color-contrast";
import { colorContrastEnhanced } from "../rules/distinguishable/color-contrast-enhanced";
import { completeChunkedAudit, expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("rendered contrast targets", () => {
  it("skips nonpainted SVG metadata but still checks HTML inside foreignObject", () => {
    setContent(`
      <svg style="color:white;background:white">
        <title>Rainfall</title>
        <desc>Average rainfall by city</desc>
        <foreignObject width="120" height="40"><p id="city">London</p></foreignObject>
      </svg>
    `);
    expectViolations(colorContrast, document, { targets: ["#city"] });
  });

  it("skips a clipped live region and retains scrollable content below the fold", () => {
    setContent(`
      <div style="position:relative;overflow:hidden;color:#aaa;background:white">
        <span style="position:absolute;left:-10000em">Slide two</span>
        <p style="margin-top:200vh">Read this later</p>
      </div>
    `);
    expectViolations(colorContrast, document, { targets: ["p"] });
  });

  it("checks solid fills even inside an overlay and ignores distant positioned media", () => {
    setContent(`
      <main style="position:relative;color:#aaa;background:white">
        <div style="position:absolute;width:30px;height:30px;right:0"><img alt=""></div>
        <span>Introduction</span>
        <div style="position:relative">
          <video style="position:absolute;width:100%;height:100%"></video>
          <button style="position:relative;font-size:16px;color:white;background:#777">Send</button>
        </div>
      </main>
    `);
    expectViolations(colorContrast, document, { targets: ["span", "button"] });
  });

  it("checks text beside distant media even when its positioned wrapper spans the row", () => {
    setContent(`
      <main style="position:relative;color:#aaa;background:white">
        <div style="position:absolute;inset:0;text-align:right"><img width="30" height="30" alt=""></div>
        <span>Introduction</span>
      </main>
    `);
    expectViolations(colorContrast, document, { targets: ["span"] });
  });

  it("distinguishes a transparent fixed menu over a hero from an opaque menu item", () => {
    setContent(`
      <header style="position:fixed;inset:0 0 auto;color:white">
        <span>News</span>
        <span style="background:#1eaaf1">Login</span>
      </header>
      <section style="height:200px;background:linear-gradient(#300,#600)"></section>
    `);
    expectViolations(colorContrast, document, { targets: ["span:last-child"] });
  });

  it("checks shadow text and ignores unslotted light DOM content", () => {
    setContent('<p id="host" style="color:#aaa;background:white">Unused</p>');
    const host = document.getElementById("host")!;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.textContent = "Rendered";
    expectViolations(colorContrast, document, { targets: ["#host"], contextMatches: /2\.32:1/ });
    shadow.innerHTML = '<span style="color:#333">Visible</span>';
    expectNoViolations(colorContrast, document);
  });

  it("checks direct shadow text with no light DOM text", () => {
    setContent('<p id="host" style="color:#aaa;background:white"></p>');
    document.getElementById("host")!.attachShadow({ mode: "open" }).textContent = "Rendered";
    expectViolations(colorContrast, document, { targets: ["#host"], contextMatches: /2\.32:1/ });
  });

  it("uses the shadow host background and honors the shadow opt-out in both audit modes", () => {
    setContent('<div id="host" style="background:#222"></div>');
    const root = document.getElementById("host")!.attachShadow({ mode: "open" });
    root.innerHTML = '<span id="caption" style="color:#333">Caption</span>';
    for (const includeShadowDom of [true, false]) {
      const options = { includeShadowDom };
      const results = [
        runAudit(document, options),
        completeChunkedAudit(createChunkedAudit(document, options)),
      ];
      for (const result of results) {
        const matches = result.violations.filter((v) => v.ruleId === colorContrast.id);
        expect(matches.map((v) => v.selector.split(" >>>iframe> ").at(-1))).toEqual(
          includeShadowDom ? ["#host >>> #caption"] : [],
        );
        if (includeShadowDom) expect(matches[0].element).toBe(root.firstElementChild);
      }
    }
  });

  it("checks slotted text against its assigned background without checking displaced fallback", () => {
    setContent(
      '<div id="host" style="background:white"><span style="color:#222">Assigned</span></div>',
    );
    const root = document.getElementById("host")!.attachShadow({ mode: "open" });
    root.innerHTML =
      '<div style="background:#222"><slot><b style="color:#222">Unused</b></slot></div>';
    expectViolations(colorContrastEnhanced, document, { targets: ["span"] });
  });
});

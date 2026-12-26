import { describe, expect, it } from "vitest";
import { createChunkedAudit, runAudit } from "../rules";
import { linkName } from "../rules/navigable/link-name";
import { completeChunkedAudit, expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("navigable/link-name", () => {
  it("ignores noscript markup when naming image links", () => {
    setContent(`
      <a id="empty" href="/home"><img alt=""><noscript><img alt="Home"></noscript></a>
      <a href="/search"><img alt="Search"><noscript><img alt=""></noscript></a>
    `);
    expectViolations(linkName, document, { targets: ["#empty"] });
  });

  it("reports unnamed links in nested open roots and resolves names within their own tree", () => {
    setContent('<span id="outside">Home</span><div id="nav"></div>');
    const root = document.querySelector("#nav")!.attachShadow({ mode: "open" });
    root.innerHTML = `<a id="home" href="/" aria-labelledby="outside"><svg></svg></a>
      <span id="title">News</span><a href="/news" aria-labelledby="title"></a>
      <div id="tools"><span slot="name">Help</span></div>`;
    const nested = root.querySelector("#tools")!.attachShadow({ mode: "open" });
    nested.innerHTML = `<a id="search" href="/search"><svg></svg></a>
      <a href="/help"><slot name="name"></slot></a>`;
    expect(linkName.applicable!(document)).toBe(true);
    for (const audit of [runAudit(document), completeChunkedAudit(createChunkedAudit(document))]) {
      const findings = audit.violations.filter((v) => v.ruleId === linkName.id);
      expect(findings.map((v) => v.selector.split(" >>>iframe> ").pop())).toEqual([
        "#nav >>> #home",
        "#nav >>> #tools >>> #search",
      ]);
      expect(findings[0].element).toBe(root.querySelector("#home"));
      expect(findings[1].element).toBe(nested.querySelector("#search"));
    }
    expect(
      runAudit(document, { includeShadowDom: false }).violations.some(
        (v) => v.ruleId === linkName.id,
      ),
    ).toBe(false);
  });

  it("ignores unassigned link content and links in hidden hosts", () => {
    setContent('<div id="host"><a href="/unused"></a></div><div hidden id="hidden"></div>');
    document.querySelector("#host")!.attachShadow({ mode: "open" }).innerHTML = "Text";
    document.querySelector("#hidden")!.attachShadow({ mode: "open" }).innerHTML =
      '<a href="/hidden"></a>';
    expectNoViolations(linkName, document);
  });

  it("reports only the unnamed link in a focusable image map", async () => {
    setContent(`
      <img width="90" height="30" alt="Planets" usemap="#planets"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='30'/%3E">
      <map name="planets">
        <area shape="rect" coords="0,0,30,30" href="/sun">
        <area shape="rect" coords="30,0,60,30" href="/earth" alt="Earth">
        <area shape="rect" coords="60,0,90,30">
      </map>
    `);
    await document.querySelector("img")!.decode();
    const sun = document.querySelector("area")!;
    sun.focus();
    expect(document.activeElement).toBe(sun);
    expectViolations(linkName, document, { targets: ['area[href="/sun"]'], impact: "serious" });
  });

  it("ignores an unnamed link inside a hidden map", () => {
    setContent(`
      <style>map { display:none }</style>
      <img width="90" height="30" alt="Planets" usemap="#planets"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='90' height='30'/%3E">
      <map name="planets"><area shape="rect" coords="0,0,30,30" href="/sun"></map>
    `);
    expectNoViolations(linkName, document);
  });
});

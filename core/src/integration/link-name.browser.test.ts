import { describe, expect, it } from "vitest";
import { linkName } from "../rules/navigable/link-name";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("navigable/link-name", () => {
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

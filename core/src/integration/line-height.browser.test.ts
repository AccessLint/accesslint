import { describe, expect, it } from "vitest";
import { lineHeight } from "../rules/distinguishable/line-height";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("distinguishable/line-height", () => {
  it("ignores tight inline !important line height when the text fits on one line", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <p style="line-height:1 !important; width:600px">Trains leave the station every hour.</p>
    `);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects()).toHaveLength(1);
    expectNoViolations(lineHeight, document);
  });

  it("reports tight inline !important line height when the same text wraps", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <p style="line-height:1 !important; width:100px">Trains leave the station every hour.</p>
    `);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectViolations(lineHeight, document, { targets: ["p"], impact: "serious" });
  });

  it("ignores the same tight !important line height declared in a stylesheet", () => {
    setContent(`
      <style>body { font-size:16px } p { line-height:1 !important }</style>
      <p style="width:100px">Trains leave the station every hour.</p>
    `);
    const p = document.querySelector("p")!;
    const text = document.createRange();
    text.selectNodeContents(p);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expect(getComputedStyle(p).lineHeight).toBe("16px");
    expectNoViolations(lineHeight, document);
  });

  it("reports a pixel line height just below 1.5 times the computed font size", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <p style="line-height:23px !important; width:100px">Trains leave the station every hour.</p>
    `);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectViolations(lineHeight, document, { targets: ["p"] });
  });

  it("accepts a pixel line height of 1.5 times the computed font size", () => {
    setContent(`
      <style>body { font-size:16px }</style>
      <p style="line-height:24px !important; width:100px">Trains leave the station every hour.</p>
    `);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectNoViolations(lineHeight, document);
  });

  it("reports inherited unitless line height when a larger child wraps", () => {
    setContent(`
      <style>div { font-size:16px; width:100px } p { font-size:20px; margin:0 }</style>
      <div style="line-height:1 !important"><p>Trains leave the station every hour.</p></div>
    `);
    const p = document.querySelector("p")!;
    expect(getComputedStyle(p).lineHeight).toBe("20px");
    const text = document.createRange();
    text.selectNodeContents(p);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectViolations(lineHeight, document, { targets: ["div"] });
  });

  it("reports tightly spaced soft wraps when the horizontal scroller allows vertical scrolling", () => {
    setContent(`
      <style>.panel { width:200px; overflow-x:auto; overflow-y:auto } p { font-size:16px; width:600px; margin:0 }</style>
      <div class="panel"><p style="line-height:1.25 !important">Trains leave the station every hour. Please check the timetable for changes to departure times during weekends and holidays.</p></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectViolations(lineHeight, document, { targets: ["p"] });
  });

  it("reports tightly spaced soft wraps inside a horizontal-only scroller", () => {
    setContent(`
      <style>.panel { width:200px; overflow-x:auto; overflow-y:hidden } p { font-size:16px; width:600px; margin:0 }</style>
      <div class="panel"><p style="line-height:1.25 !important">Trains leave the station every hour. Please check the timetable for changes to departure times during weekends and holidays.</p></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects().length).toBeGreaterThan(1);
    expectViolations(lineHeight, document, {
      targets: ["p"],
      ruleId: "distinguishable/line-height",
      impact: "serious",
    });
  });

  it("ignores the same tight paragraph when a horizontal-only scroller keeps it on one line", () => {
    setContent(`
      <style>.panel { width:200px; overflow-x:auto; overflow-y:hidden } p { font-size:16px; width:600px; margin:0; white-space:nowrap }</style>
      <div class="panel"><p style="line-height:1.25 !important">Trains leave the station every hour. Please check the timetable for changes to departure times during weekends and holidays.</p></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    const text = document.createRange();
    text.selectNodeContents(document.querySelector("p")!);
    expect(text.getClientRects()).toHaveLength(1);
    expectNoViolations(lineHeight, document);
  });
});

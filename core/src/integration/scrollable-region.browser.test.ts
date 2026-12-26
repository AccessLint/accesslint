import { describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import { focusOrder } from "../rules/keyboard-accessible/focus-order";
import { scrollableRegion } from "../rules/keyboard-accessible/scrollable-region";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

const RULE_ID = "keyboard-accessible/scrollable-region";

describe(RULE_ID, () => {
  it("accepts a named region in the tab order when arrow keys scroll its content", async () => {
    setContent(`
      <button id="before">Before</button>
      <section role="region" aria-label="Departures" tabindex="0" style="overflow:auto; height:100px">
        <div style="height:400px">First departure</div>
      </section>
    `);
    const panel = document.querySelector("section")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(panel);
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => panel.scrollTop).toBeGreaterThan(0);
    expectNoViolations(scrollableRegion, document);
    expectNoViolations(focusOrder, document);
  });

  it("reports an unnecessary tab stop on a region whose content fits", () => {
    setContent(`
      <button id="before">Before</button>
      <section role="region" aria-label="Departures" tabindex="0" style="overflow:auto; height:100px">
        <div style="height:100px">First departure</div>
      </section>
    `);
    const panel = document.querySelector("section")!;
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
    expectViolations(focusOrder, document, { targets: ["section"] });
  });

  it("reports a panel skipped by Tab with no focusable descendants", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(document.querySelector("#after"));
    await userEvent.keyboard("{ArrowDown}");
    expect(panel.scrollTop).toBe(0);
    expect(window.scrollY).toBe(0);
    expectViolations(scrollableRegion, document, {
      targets: [".panel"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a panel reached by Tab and scrolled using ArrowDown with tabindex=0", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="0"><div><span>First departure</span><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(panel);
    expect(panel.scrollTop).toBe(0);
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => panel.scrollTop).toBeGreaterThan(0);
    expect(window.scrollY).toBe(0);
    expectNoViolations(scrollableRegion, document);
  });

  it("accepts a natively tabbable panel that scrolls with ArrowDown", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto"><div><span>First departure</span><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(panel);
    expect(panel.matches(":focus-visible")).toBe(true);
    expect(panel.scrollTop).toBe(0);
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => panel.scrollTop).toBeGreaterThan(0);
    expect(window.scrollY).toBe(0);
    expectNoViolations(scrollableRegion, document);
    expect(document.activeElement).toBe(panel);
  });

  it("reports a panel excluded from Tab even after programmatic focus", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector<HTMLElement>(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(document.querySelector("#after"));
    panel.focus();
    expect(document.activeElement).toBe(panel);
    expect(panel.matches(":focus-visible")).toBe(true);
    expectViolations(scrollableRegion, document, {
      targets: [".panel"],
      ruleId: RULE_ID,
      impact: "serious",
    });
    expect(document.activeElement).toBe(panel);
  });

  it("accepts a panel that scrolls while a tabbable child link has focus", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><a href="/first">First departure</a><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(document.querySelector("a"));
    expect(panel.scrollTop).toBe(0);
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => panel.scrollTop).toBeGreaterThan(0);
    expect(window.scrollY).toBe(0);
    expectNoViolations(scrollableRegion, document);
  });

  it("reports a panel when Tab skips both the panel and its only link", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><a href="/first" tabindex="-1">First departure</a><span>Last departure</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(document.querySelector("#after"));
    await userEvent.keyboard("{ArrowDown}");
    expect(panel.scrollTop).toBe(0);
    expect(window.scrollY).toBe(0);
    expectViolations(scrollableRegion, document, {
      targets: [".panel"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts a panel when Tab skips one link but reaches the next", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { height:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1">
        <div><a href="/first" tabindex="-1">First departure</a><a id="last" href="/last">Last departure</a></div>
      </div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(document.querySelector("#last"));
    await userEvent.keyboard("{ArrowDown}");
    await expect.poll(() => panel.scrollTop).toBeGreaterThan(0);
    expect(window.scrollY).toBe(0);
    expectNoViolations(scrollableRegion, document);
  });

  it("reports an overflowing panel with forced scrollbars excluded from the tab order", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:scroll" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectViolations(scrollableRegion, document, { targets: [".panel"] });
  });

  it("accepts a panel whose content fits", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:100px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
  });

  it("ignores clipped content even when it overflows", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:hidden" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
  });

  it("ignores content overflowing visibly without a scrollbar", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:visible" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
  });

  it("reports a horizontally overflowing panel outside the tab order", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:flex; justify-content:space-between; width:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First</span><span>Last</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    expectViolations(scrollableRegion, document, { targets: [".panel"] });
  });

  it("accepts a tabbable panel that scrolls with ArrowRight", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:flex; justify-content:space-between; width:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto" tabindex="0"><div><span>First</span><span>Last</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(panel);
    expect(panel.scrollLeft).toBe(0);
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(() => panel.scrollLeft).toBeGreaterThan(0);
    expect(window.scrollX).toBe(0);
    expectNoViolations(scrollableRegion, document);
  });

  it("accepts a natively tabbable panel that scrolls with ArrowRight", async () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:flex; justify-content:space-between; width:400px }</style>
      <button id="before">Before</button>
      <div class="panel" style="overflow:auto"><div><span>First</span><span>Last</span></div></div>
      <button id="after">After</button>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth).toBeGreaterThan(panel.clientWidth);
    expect(panel.scrollHeight).toBe(panel.clientHeight);
    document.querySelector<HTMLButtonElement>("#before")!.focus();
    await userEvent.tab();
    expect(document.activeElement).toBe(panel);
    expect(panel.matches(":focus-visible")).toBe(true);
    expect(panel.scrollLeft).toBe(0);
    await userEvent.keyboard("{ArrowRight}");
    await expect.poll(() => panel.scrollLeft).toBeGreaterThan(0);
    expect(window.scrollX).toBe(0);
    expectNoViolations(scrollableRegion, document);
    expect(document.activeElement).toBe(panel);
  });

  it("ignores ten pixels of horizontal overflow under the rule's 14px cutoff", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:flex; justify-content:space-between; width:210px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First</span><span>Last</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollWidth - panel.clientWidth).toBe(10);
    expectNoViolations(scrollableRegion, document);
  });

  it("ignores a small scrollable element under the rule's size cutoff", () => {
    setContent(`
      <style>.panel { width:50px; height:50px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
  });

  it("ignores overflow from an empty spacer", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1"><div></div></div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectNoViolations(scrollableRegion, document);
  });

  it("reports an overflowing image-only panel excluded from the tab order", () => {
    setContent(`
      <style>.panel { width:200px; height:100px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1">
        <img width="150" height="400" alt="Route map" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 400'%3E%3Cpath d='M10 10L140 390' stroke='blue' stroke-width='5'/%3E%3C/svg%3E">
      </div>
    `);
    const panel = document.querySelector(".panel")!;
    expect(panel.scrollHeight).toBeGreaterThan(panel.clientHeight);
    expectViolations(scrollableRegion, document, { targets: [".panel"] });
  });

  it("ignores a panel marked aria-hidden", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1" aria-hidden="true"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    expectNoViolations(scrollableRegion, document);
  });

  it("exempts a panel with the presentation role", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1" role="presentation"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    expectNoViolations(scrollableRegion, document);
  });

  it("exempts a panel with role none", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1" role="none"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    expectNoViolations(scrollableRegion, document);
  });

  it("leaves keyboard handling to a listbox", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1" role="listbox"><div role="option"><span>First departure</span><span>Last departure</span></div></div>
    `);
    expectNoViolations(scrollableRegion, document);
  });

  it("leaves keyboard handling to a tab panel", () => {
    setContent(`
      <style>.panel { width:200px; height:100px } .panel > div { display:grid; align-content:space-between; height:400px }</style>
      <div class="panel" style="overflow:auto" tabindex="-1" role="tabpanel"><div><span>First departure</span><span>Last departure</span></div></div>
    `);
    expectNoViolations(scrollableRegion, document);
  });
});

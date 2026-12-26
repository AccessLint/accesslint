import { describe, it, vi } from "vitest";
import { labelContentMismatch } from "../rules/labels-and-names/label-content-mismatch";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("label text under the CSS cascade", () => {
  it("ignores clipped hints but compares the remaining visible words", () => {
    setContent(`
      <style>
        .hint { position:absolute; width:1px; height:1px; overflow:hidden; clip:rect(0,0,0,0) }
        .clipped { clip-path:inset(50%) }
      </style>
      <a href="/jobs" aria-label="Careers">Careers<span class="hint">Opens in a new tab</span></a>
      <a href="/map" aria-label="Map">Map<span class="clipped">Opens a dialog</span></a>
      <a href="/menu" aria-label="Menu">Lunch menu<span class="hint">PDF</span></a>
    `);
    expectViolations(labelContentMismatch, document, { targets: ['a[href="/menu"]'] });
  });

  it("ignores unrendered fallback markup on an image link", () => {
    setContent(`
      <a href="/map" aria-label="Campus map">
        <img alt="Campus map"><noscript><img alt="Campus map"></noscript>
      </a>
    `);
    expectNoViolations(labelContentMismatch, document);
  });

  it("treats a Material icon rendered at one em as a glyph and keeps adjacent words", () => {
    setContent(`
      <style>.icon { font: 24px "Material Icons Outlined" }</style>
      <button aria-label="Next slide"><span class="icon">keyboard_arrow_up</span></button>
      <button id="wrong" aria-label="Open"><span class="icon">arrow_forward</span>Next</button>
    `);
    const bounds = vi
      .spyOn(Range.prototype, "getBoundingClientRect")
      .mockReturnValue(new DOMRect(0, 0, 24, 24));
    try {
      expectViolations(labelContentMismatch, document, {
        targets: ["#wrong"],
        messageMatches: /"Next"/,
      });
    } finally {
      bounds.mockRestore();
    }
  });

  it("keeps literal icon names when a font falls back to ordinary text", () => {
    setContent(`
      <button aria-label="More"><span style="font:24px 'Material Icons Outlined',monospace">keyboard_arrow_up</span></button>
      <button aria-label="More"><span class="icon">see_more</span></button>
    `);
    expectViolations(labelContentMismatch, document, { count: 2 });
  });

  it("ignores text in a collapsed popup inside a link", () => {
    setContent(`
      <style>.popup { display: none }</style>
      <a href="/story" aria-label="Read the full story, Chapter 4">
        Read the full story
        <span class="popup">Opens in a new window and requires sign in</span>
      </a>
    `);
    expectNoViolations(labelContentMismatch, document);
  });

  it("reports the link when the popup reveals extra text", () => {
    setContent(`
      <style>.popup { display: block }</style>
      <a href="/story" aria-label="Read the full story, Chapter 4">
        Read the full story
        <span class="popup">Opens in a new window and requires sign in</span>
      </a>
    `);
    expectViolations(labelContentMismatch, document, { targets: ['a[href="/story"]'] });
  });

  it("ignores button text hidden by visibility", () => {
    setContent(`
      <style>.stock { visibility: hidden }</style>
      <button aria-label="Add to cart now">
        Add to cart
        <span class="stock">Widget Deluxe, three in stock, ships Tuesday</span>
      </button>
    `);
    expectNoViolations(labelContentMismatch, document);
  });

  it("reports the button when its extra words become visible", () => {
    setContent(`
      <style>.stock { visibility: visible }</style>
      <button aria-label="Add to cart now">
        Add to cart
        <span class="stock">Widget Deluxe, three in stock, ships Tuesday</span>
      </button>
    `);
    expectViolations(labelContentMismatch, document, { targets: ["button"] });
  });

  it("reports only the visible mismatch in a carousel with a named card and a hidden slide", () => {
    setContent(`
      <style>
        .slide { display: none }
        .slide.current { display: block }
        .tags span { display: inline-block }
      </style>
      <div class="slide current">
        <a href="/rivers" aria-label="The Shape of Quiet Rivers, ">
          <h3>The Shape of Quiet Rivers</h3>
          <div class="tags"><span>Field Notes</span><span>Essays</span><span>Talks</span></div>
        </a>
        <a href="/trails" aria-label="Read more"><h3>A Longer Way Around</h3></a>
      </div>
      <div class="slide">
        <a href="/peaks" aria-label="Read more"><h3>A Longer Way Around</h3></a>
      </div>
    `);
    expectViolations(labelContentMismatch, document, { targets: ['a[href="/trails"]'] });
  });

  it("reports only the button outside a visibility-hidden ancestor", () => {
    setContent(`
      <style>.offstage { visibility: hidden }</style>
      <div class="offstage"><button aria-label="Send email">Submit</button></div>
      <button id="visible" aria-label="Send email">Submit</button>
    `);
    expectViolations(labelContentMismatch, document, { targets: ["#visible"] });
  });

  it("ignores a mismatched field inside a collapsed form step", () => {
    setContent(`
      <style>.step { display: none }</style>
      <div class="step">
        <label for="ship">Shipping address</label>
        <input id="ship" aria-label="Billing address">
      </div>
    `);
    expectNoViolations(labelContentMismatch, document);
  });

  it("reports the mismatched field when the form step opens", () => {
    setContent(`
      <style>.step { display: block }</style>
      <div class="step">
        <label for="ship">Shipping address</label>
        <input id="ship" aria-label="Billing address">
      </div>
    `);
    expectViolations(labelContentMismatch, document, { targets: ["#ship"] });
  });
});

import { describe, it } from "vitest";
import { labelContentMismatch } from "../rules/labels-and-names/label-content-mismatch";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("label text under the CSS cascade", () => {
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

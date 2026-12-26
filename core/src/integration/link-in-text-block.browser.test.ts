import { describe, it } from "vitest";
import { linkInTextBlock } from "../rules/distinguishable/link-in-text-block";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("link colors in rendered prose", () => {
  it("compares only the visible link and surrounding words", () => {
    setContent(`
      <style>
        .hidden { display: none }
        .invisible { visibility: hidden }
        p { color: #55565b }
        a { color: #212427; text-decoration: none }
      </style>
      <p>
        More news today
        <span class="hidden"><a href="/hidden">Hidden</a></span>
        <span class="invisible"><a href="/invisible">Invisible</a></span>
        <a href="/story">Story</a>
      </p>
      <p><span class="hidden">More news today</span><a href="/only">Only link</a></p>
    `);
    expectViolations(linkInTextBlock, document, { targets: ['a[href="/story"]'] });
  });

  it("uses the colors of visible link text instead of wrapper colors", () => {
    setContent(`
      <style>
        p { color: black }
        a { color: red; text-decoration: none }
        span { color: #323232 }
      </style>
      <p>Read our <a href="/guide"><span>guide</span></a> today.</p>
    `);
    expectViolations(linkInTextBlock, document, { targets: ["a"], contextMatches: /1\.64:1/ });
  });

  it("accepts a distinct heading inside an anchor", () => {
    setContent(`
      <style>
        div { background: black; color: white; font-size: 16px }
        a { color: #1eaaf1; text-decoration: none }
        h4 { color: white; font-size: 24px; font-weight: 500 }
      </style>
      <div><a href="/guide"><h4>Our guide</h4></a><p>Learn about our school.</p></div>
    `);
    expectNoViolations(linkInTextBlock, document);
  });
});

import { describe, it } from "vitest";
import { linkInTextBlock } from "../rules/distinguishable/link-in-text-block";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("link colors in rendered prose", () => {
  it("ignores a standalone link next to a separate paragraph", () => {
    setContent(`
      <style>div { color: black } a { color: #323232; text-decoration: none }</style>
      <div><a href="/guide">Guide</a><p>Learn about our school.</p></div>
    `);
    expectNoViolations(linkInTextBlock, document);
  });

  it("ignores a link when the only other words belong to a script", () => {
    setContent(`
      <style>div { color: black } a { color: #323232; text-decoration: none }</style>
      <div><a href="/guide">Guide</a><script type="text/plain">Learn about our school.</script></div>
    `);
    expectNoViolations(linkInTextBlock, document);
  });

  it("compares a link to inline prose even when a paragraph precedes it", () => {
    setContent(`
      <style>
        div { color: black }
        p { color: white }
        a { color: #323232; text-decoration: none }
      </style>
      <div>
        <p><span>Learn about our school.</span></p>
        <span>Read our</span> <a href="/guide">guide</a> today.
      </div>
    `);
    expectViolations(linkInTextBlock, document, { targets: ["a"], contextMatches: /1\.64:1/ });
  });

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
      <div><a href="/guide"><h4>Our guide</h4></a>Learn about our school.</div>
    `);
    expectNoViolations(linkInTextBlock, document);
  });
});

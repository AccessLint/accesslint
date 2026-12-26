import { afterEach, describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { linkInTextBlock } from "./link-in-text-block";
import { clearColorCaches } from "../utils/color";

const RULE_ID = "distinguishable/link-in-text-block";

describe(RULE_ID, () => {
  afterEach(clearColorCaches);

  // --- Fail cases ---

  it("reports an unmarked gray link in black prose", () => {
    // rgb(50,50,50) on rgb(0,0,0): ~1.6:1 contrast — below 3:1 threshold
    const [violation] = expectViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none">guide</a> today.</p>',
      { targets: ["a"], ruleId: RULE_ID, impact: "serious", contextMatches: /1\.64:1/ },
    );
    expect(violation.fix).toMatchObject({ type: "suggest" });
  });

  it("reports a dark gray link with text-decoration-line set to none", () => {
    // rgb(0,0,0) vs rgb(30,30,30): both very dark, ratio close to 1:1
    expectViolations(
      linkInTextBlock,
      '<p style="color: black">Read our <a href="/guide" style="color: #1e1e1e; text-decoration-line: none">guide</a> today.</p>',
      { targets: ["a"], contextMatches: /1\.26:1/ },
    );
  });

  it("recognizes non-Latin prose around a low-contrast link", () => {
    expectViolations(
      linkInTextBlock,
      '<p style="color: black">这是一段中文文本 <a href="/guide" style="color: #323232; text-decoration: none">链接</a> 更多文本</p>',
      { targets: ["a"] },
    );
  });

  // --- Pass cases ---

  it("accepts the same gray link with an underline", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: underline">guide</a> today.</p>',
    );
  });

  it("accepts a bottom border as a visual cue", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none; border-bottom: 1px solid black">guide</a> today.</p>',
    );
  });

  it("accepts a bold link in regular text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none; font-weight: 700">guide</a> today.</p>',
    );
  });

  it("accepts an italic link in upright text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none; font-style: italic">guide</a> today.</p>',
    );
  });

  it("accepts a link with a larger font than the surrounding text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none; font-size: 20px">guide</a> today.</p>',
    );
  });

  it("accepts an underline on the text inside a link", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none"><span style="text-decoration: underline">guide</span></a> today.</p>',
    );
  });

  it("accepts a link with more than 3:1 contrast against surrounding text", () => {
    // Blue (#0000ff) on black (#000000): blue luminance ~0.0722, black ~0
    // ratio = (0.0722 + 0.05) / (0 + 0.05) = 2.44 — not enough
    // Use a brighter contrast: #0066cc on #000000
    // Let's use red (#ff0000) on black — red luminance = 0.2126, ratio = (0.2126+0.05)/(0+0.05) = 5.25
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: red; text-decoration: none">guide</a> today.</p>',
    );
  });

  it("ignores links with the same color as the surrounding text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: black; text-decoration: none">guide</a> today.</p>',
    );
  });

  it("ignores a link that is the only content of its block", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black"><a href="/guide" style="color: #323232; text-decoration: none">Read our guide</a></p>',
    );
  });

  it("ignores a link next to a single metadata label", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black">Author: <a href="/author" style="color: #323232; text-decoration: none">Sam Lee</a></p>',
    );
  });

  it("ignores a row of links separated only by punctuation", () => {
    expectNoViolations(
      linkInTextBlock,
      `<p style="color: black">
        <a href="/guide" style="color: #323232; text-decoration: none">Read our guide</a> |
        <a href="/help" style="color: #323232; text-decoration: none">Get help</a>
      </p>`,
    );
  });

  it("ignores a block-level link", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none; display: block">guide</a> today.</p>',
    );
  });

  it("ignores an aria-hidden link", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" aria-hidden="true" style="color: #323232; text-decoration: none">guide</a> today.</p>',
    );
  });

  it("ignores an image-only link with alternative text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none"><img src="guide.png" alt="guide"></a> today.</p>',
    );
  });

  it("ignores prose inside a navigation landmark", () => {
    expectNoViolations(
      linkInTextBlock,
      '<nav><p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none">guide</a> today.</p></nav>',
    );
  });

  it("ignores prose inside an explicit navigation role", () => {
    expectNoViolations(
      linkInTextBlock,
      '<div role="navigation"><p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none">guide</a> today.</p></div>',
    );
  });

  it("ignores prose in a footer", () => {
    expectNoViolations(
      linkInTextBlock,
      '<footer><p style="color: black; font-size: 16px">Read our <a href="/guide" style="color: #323232; text-decoration: none">guide</a> today.</p></footer>',
    );
  });

  it("checks paragraphs in headers and banners", () => {
    const paragraph =
      '<p style="color: #434343">We use cookies. <a href="/privacy" style="color: #005c98; text-decoration: none">Privacy policy</a></p>';
    expectViolations(
      linkInTextBlock,
      `<header>${paragraph}</header><div role="banner">${paragraph}</div>`,
      { targets: ["header a", '[role="banner"] a'], contextMatches: /1\.41:1/ },
    );
  });

  it("ignores a header menu outside paragraph text", () => {
    expectNoViolations(
      linkInTextBlock,
      '<header style="color: black">Our products <a href="/shop" style="color: #323232; text-decoration: none">Shop</a></header>',
    );
  });

  it("ignores navigation inside a header", () => {
    expectNoViolations(
      linkInTextBlock,
      '<header><nav><p style="color: black">Read our <a href="/guide" style="color: #323232; text-decoration: none">guide</a> today.</p></nav></header>',
    );
  });

  it("composites translucent prose over its background before comparing colors", () => {
    expectNoViolations(
      linkInTextBlock,
      '<p style="background-color: white; color: rgba(0,0,0,0.5)">Read our <a href="/guide" style="color: #222; text-decoration: none">guide</a> today.</p>',
    );
  });

  it("reports the blended color of translucent link text", () => {
    expectViolations(
      linkInTextBlock,
      '<p style="background-color: white; color: black">Read our <a href="/guide" style="color: rgba(0,0,0,0.8); text-decoration: none">guide</a> today.</p>',
      { targets: ["a"], contextMatches: /link color: #333333/ },
    );
  });
});

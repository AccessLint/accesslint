import { afterEach, describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { colorContrast } from "./color-contrast";
import { clearColorCaches } from "../utils/color";

const RULE_ID = "distinguishable/color-contrast";

describe(RULE_ID, () => {
  afterEach(clearColorCaches);

  it("reports normal text just below 4.5:1 and identifies the colors", () => {
    const [violation] = expectViolations(
      colorContrast,
      '<p style="color: #777; background-color: white; font-size: 19px">Read more</p>',
      { targets: ["p"], ruleId: RULE_ID, impact: "serious", contextMatches: /4\.48:1/ },
    );
    expect(violation.context).toContain("#777777");
    expect(violation.context).toContain("#ffffff");
    expect(violation.context).toContain("4.5:1");
    expect(violation.fix).toMatchObject({ type: "suggest" });
  });

  it("accepts normal text with a darker foreground that meets AA", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: #646464; background-color: white; font-size: 19px">Read more</p>',
    );
  });

  it("accepts the lighter gray on large text", () => {
    // Large text (>=24px) only requires 3:1 ratio
    // rgb(119,119,119) on white gives ~4.17:1 — passes 3:1 for large text
    expectNoViolations(
      colorContrast,
      '<p style="color: #777; background-color: white; font-size: 24px">Read more</p>',
    );
  });

  it("accepts the lighter gray on 19px text when bold", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: #777; background-color: white; font-size: 19px; font-weight: 700">Read more</p>',
    );
  });

  it("reports the actual contrast ratio of the button text", () => {
    expectViolations(
      colorContrast,
      '<button style="color: rgb(100, 100, 100); background-color: rgb(120, 120, 120)">Save</button>',
      { targets: ["button"], contextMatches: /1\.34:1/ },
    );
  });

  it("ignores the same button text when disabled", () => {
    expectNoViolations(
      colorContrast,
      '<button disabled style="color: rgb(100, 100, 100); background-color: rgb(120, 120, 120)">Save</button>',
    );
  });

  it("reports each element once when text surrounds a child", () => {
    // p and em are separate elements — each reported at most once
    expectViolations(
      colorContrast,
      '<p style="color: #646464; background-color: #787878">First <em style="color: #646464; background-color: #787878">second</em> third</p>',
      { targets: ["p", "em"] },
    );
  });

  it("reports a visible payment reminder with low contrast", () => {
    expectViolations(
      colorContrast,
      '<p style="color: #ccc; background-color: white; font-size: 16px">Payment is due today.</p>',
      { targets: ["p"], ruleId: RULE_ID, impact: "serious", contextMatches: /1\.61:1/ },
    );
  });

  it("reports low contrast when the visible payment reminder has aria-hidden", () => {
    expectViolations(
      colorContrast,
      '<p aria-hidden="true" style="color: #ccc; background-color: white; font-size: 16px">Payment is due today.</p>',
      { targets: ["p"], ruleId: RULE_ID, impact: "serious", contextMatches: /1\.61:1/ },
    );
  });

  it("ignores text hidden both visually and from assistive technology", () => {
    expectNoViolations(
      colorContrast,
      '<p aria-hidden="true" style="color: white; background-color: white">Payment is due today.</p>',
    );
  });

  it("reports invisible foreground text that remains available to assistive technology", () => {
    expectViolations(
      colorContrast,
      '<p style="color: white; background-color: white">Payment is due today.</p>',
      {
        targets: ["p"],
      },
    );
  });

  it("ignores text removed from display", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: #ccc; background-color: white; font-size: 16px; display: none">Payment is due today.</p>',
    );
  });

  it("ignores text with hidden visibility", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: #ccc; background-color: white; font-size: 16px; visibility: hidden">Payment is due today.</p>',
    );
  });

  it("ignores text clipped to an empty rectangle", () => {
    expectNoViolations(
      colorContrast,
      '<span style="color: #ccc; background-color: white; position: absolute; clip: rect(0, 0, 0, 0)">Caption</span>',
    );
  });

  it("ignores text hidden by an inset clip path", () => {
    expectNoViolations(
      colorContrast,
      '<span style="color: #ccc; background-color: white; position: absolute; clip-path: inset(50%)">Caption</span>',
    );
  });

  it("ignores text hidden in a one-pixel box", () => {
    expectNoViolations(
      colorContrast,
      '<span style="color: #ccc; background-color: white; position: absolute; width: 1px; height: 1px; overflow: hidden">Caption</span>',
    );
  });

  it("ignores text on a background image without a solid fallback", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: #ccc; background-image: url(hero.jpg)">Caption</p>',
    );
  });

  it("ignores text when an ancestor supplies a background image", () => {
    expectNoViolations(
      colorContrast,
      '<div style="background-image: url(hero.jpg)"><p style="color: #ccc">Caption</p></div>',
    );
  });

  it("ignores whitespace-only text nodes", () => {
    expectNoViolations(colorContrast, '<p style="color: #ccc; background-color: white">   </p>');
  });

  it("ignores the source text of scripts and styles", () => {
    expectNoViolations(
      colorContrast,
      '<body><script style="color: #ccc; background-color: white">var x = 1;</script><style style="color: #ccc; background-color: white">p { color: red }</style></body>',
    );
  });

  it("reports low contrast in space-separated RGB colors", () => {
    expectViolations(
      colorContrast,
      '<p style="color: rgb(0 0 0); background-color: rgb(50 50 50)">Read more</p>',
      { targets: ["p"], contextMatches: /1\.64:1/ },
    );
  });

  it("reports low contrast with an explicit RGB alpha channel", () => {
    expectViolations(
      colorContrast,
      '<p style="color: rgb(0 0 0 / 1); background-color: rgb(50 50 50)">Read more</p>',
      { targets: ["p"] },
    );
  });

  it("ignores the same text with a fully transparent foreground", () => {
    expectNoViolations(
      colorContrast,
      '<p style="color: rgb(0 0 0 / 0); background-color: rgb(50 50 50)">Read more</p>',
    );
  });

  it("reports low contrast through a neutral filter on the page", () => {
    // Dark-mode plugins set filter: grayscale(0) on <html> as a toggle hook
    expectViolations(
      colorContrast,
      '<html style="filter: grayscale(0)"><body><p style="color: #ccc; background-color: white">Caption</p></body></html>',
      { targets: ["p"] },
    );
  });

  it("reports low contrast when all ancestor filters are neutral", () => {
    expectViolations(
      colorContrast,
      '<div style="filter: grayscale(0) brightness(1)"><p style="color: #ccc; background-color: white">Caption</p></div>',
      { targets: ["p"] },
    );
  });

  it("skips contrast when a neutral filter is followed by a blur", () => {
    expectNoViolations(
      colorContrast,
      '<div style="filter: grayscale(0) blur(5px)"><p style="color: #ccc; background-color: white">Caption</p></div>',
    );
  });

  // --- Semi-transparent background compositing ---

  it("accepts black text over translucent red on white", () => {
    // rgba(255,0,0,0.5) over white → rgb(255,128,128) ≈ pink
    // Black text on pink should pass contrast
    expectNoViolations(
      colorContrast,
      '<div style="background-color: white"><p style="color: black; background-color: rgba(255, 0, 0, 0.5)">Text</p></div>',
    );
  });

  it("reports black text over the same translucent red on black", () => {
    expectViolations(
      colorContrast,
      '<div style="background-color: black"><p style="color: black; background-color: rgba(255, 0, 0, 0.5)">Text</p></div>',
      { targets: ["p"], contextMatches: /#800000/ },
    );
  });

  it("reports white text over one translucent black layer", () => {
    expectViolations(
      colorContrast,
      '<div style="background-color: white"><p style="color: white; background-color: rgba(0, 0, 0, 0.5)">Text</p></div>',
      { targets: ["p"], contextMatches: /3\.95:1/ },
    );
  });

  it("accepts white text after adding a second translucent black layer", () => {
    // Two semi-transparent layers over white
    // Two 50% black layers over white → dark background, white text should pass
    expectNoViolations(
      colorContrast,
      `<div style="background-color: white">
        <div style="background-color: rgba(0, 0, 0, 0.5)">
          <p style="color: white; background-color: rgba(0, 0, 0, 0.5)">Text</p>
        </div>
      </div>`,
    );
  });

  it("accepts white text over a dark translucent layer without an explicit base", () => {
    // No explicit parent background — defaults to white
    // rgba(0,0,0,0.9) over white → nearly black → white text should pass
    expectNoViolations(
      colorContrast,
      '<p style="color: white; background-color: rgba(0, 0, 0, 0.9)">Text</p>',
    );
  });

  // --- Text-shadow handling ---

  it("accepts text with a contrasting white shadow", () => {
    // Black text on gray bg (base ~4.18:1 fails 4.5), but white shadow → fg-vs-shadow=21:1
    expectNoViolations(
      colorContrast,
      '<p style="color: black; background-color: #6f6f6f; text-shadow: 0px 0px 2px rgb(255, 255, 255)">Text</p>',
    );
  });

  it("reports text when the shadow also has low contrast", () => {
    // Dark gray text on dark gray bg with dark shadow — all similar, all low contrast
    expectViolations(
      colorContrast,
      '<p style="color: #646464; background-color: #787878; text-shadow: 0px 0px 2px rgb(110, 110, 110)">Text</p>',
      { targets: ["p"] },
    );
  });

  it("retains high contrast when the shadow matches the text", () => {
    // Black text on white bg (21:1), black shadow — shadow is irrelevant
    expectNoViolations(
      colorContrast,
      '<p style="color: black; background-color: white; text-shadow: 1px 1px 2px rgb(0, 0, 0)">Text</p>',
    );
  });

  // --- Visual background overlap detection ---

  it("reports low contrast beside an image in normal flow", () => {
    // Neither the text nor the image is positioned — no overlap possible
    expectViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><img src="hero.jpg"><p style="color: #ccc">Caption</p></div>',
      { targets: ["p"] },
    );
  });

  it("ignores text positioned over a sibling image", () => {
    expectNoViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><img src="hero.jpg"><p style="color: #ccc; position: absolute">Caption</p></div>',
    );
  });

  it("ignores text beside an absolutely positioned image", () => {
    expectNoViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><img src="hero.jpg" style="position: absolute"><p style="color: #ccc">Caption</p></div>',
    );
  });

  it("ignores text positioned over a sibling video", () => {
    expectNoViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><video></video><p style="color: #ccc; position: absolute">Caption</p></div>',
    );
  });

  it("ignores text positioned over an image in a wrapper", () => {
    expectNoViolations(
      colorContrast,
      `<div style="position: relative; background-color: white">
        <div><picture><img src="hero.jpg"></picture></div>
        <p style="color: #ccc; position: absolute">Caption</p>
      </div>`,
    );
  });

  it("reports low contrast beside a background image in normal flow", () => {
    // Sibling has bg-image but is NOT positioned — no visual overlap
    expectViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><div style="background-image: url(hero.jpg)"></div><p style="color: #ccc">Caption</p></div>',
      { targets: ["p"] },
    );
  });

  it("ignores text beside a positioned background image", () => {
    expectNoViolations(
      colorContrast,
      '<div style="position: relative; background-color: white"><div style="position: absolute; background-image: url(hero.jpg)"></div><p style="color: #ccc">Caption</p></div>',
    );
  });
});

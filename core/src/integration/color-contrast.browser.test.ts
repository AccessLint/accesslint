import { describe, it } from "vitest";
import { colorContrast } from "../rules/distinguishable/color-contrast";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("CSS cascade and inheritance", () => {
  it("reports only the paragraph styled with a low-contrast class", () => {
    setContent(`
      <style>
        .muted { color: #999; background: #aaa }
        .clear { color: black; background: white }
      </style>
      <p class="muted">Caption</p>
      <p class="clear">Description</p>
    `);
    expectViolations(colorContrast, document, {
      targets: [".muted"],
      impact: "serious",
      contextMatches: /1\.23:1/,
    });
  });

  it("uses the inline color overriding the low-contrast class", () => {
    setContent(`
      <style>.muted { color: #999; background: #aaa }</style>
      <p class="muted" style="color: black">Caption</p>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("uses the more specific color even when the class comes last", () => {
    setContent(`
      <style>
        #caption { color: black }
        .muted { color: #999; background: #aaa }
      </style>
      <p class="muted" id="caption">Caption</p>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("compares the inherited foreground with the nearest ancestor background", () => {
    setContent(`
      <style>
        body { color: #222; background: white }
        .panel { background: #333 }
      </style>
      <div class="panel"><p>Caption</p></div>
    `);
    expectViolations(colorContrast, document, { targets: ["p"], contextMatches: /1\.26:1/ });
  });

  it("accepts the same panel with a lighter inherited foreground", () => {
    setContent(`
      <style>
        body { color: white; background: white }
        .panel { background: #333 }
      </style>
      <div class="panel"><p>Caption</p></div>
    `);
    expectNoViolations(colorContrast, document);
  });
});

describe("browser font defaults", () => {
  it("reports 3.95:1 for the paragraph but accepts the default heading", () => {
    setContent(`
      <style>body { color: #808080; background: white }</style>
      <h1>Heading</h1>
      <p>Paragraph</p>
    `);
    expectViolations(colorContrast, document, {
      targets: ["p"],
      contextMatches: /3\.95:1.*4\.5:1/,
    });
  });

  it("applies the large-text threshold to the browser's bold text at 19px", () => {
    setContent(`
      <style>p { color: #808080; background: white; font-size: 19px }</style>
      <p>Regular <b>Bold</b></p>
    `);
    expectViolations(colorContrast, document, { targets: ["p"], contextMatches: /3\.95:1/ });
  });
});

describe("pseudo-element backgrounds", () => {
  it("reports low contrast when an empty ancestor pseudo-element paints nothing", () => {
    setContent(`
      <style>
        body { background: black }
        .promo { display: grid; color: black }
        .promo::before, .promo span { grid-area: 1 / 1 }
        .promo::before { content: "" }
      </style>
      <div class="promo"><span>Special offer</span></div>
    `);
    expectViolations(colorContrast, document, { targets: ["span"], contextMatches: /ratio: 1:1/ });
  });

  it("skips text over an ancestor's empty-content ::before background", () => {
    setContent(`
      <style>
        body { background: black }
        .promo { display: grid; color: black }
        .promo::before, .promo span { grid-area: 1 / 1 }
        .promo::before { content: ""; background: white }
      </style>
      <div class="promo"><span>Special offer</span></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("skips text over its own positioned ::after overlay", () => {
    setContent(`
      <style>
        body { background: black }
        .promo { position: relative; isolation: isolate; color: black }
        .promo::after { content: " "; position: absolute; inset: 0; background: white; z-index: -1 }
      </style>
      <div class="promo">Special offer</div>
    `);
    expectNoViolations(colorContrast, document);
  });
});

describe("visibility and opacity", () => {
  it("accounts for the effect of ancestor opacity on black text over white", () => {
    setContent(`
      <style>
        body { color: black; background: white }
        .panel { opacity: 0.5 }
      </style>
      <div class="panel"><p>Caption</p></div>
    `);
    expectViolations(colorContrast, document, { targets: ["p"], contextMatches: /3\.95:1/ });
  });

  it("skips text in a completely transparent ancestor", () => {
    setContent(`
      <style>
        body { color: black; background: white }
        .panel { opacity: 0 }
      </style>
      <div class="panel"><p>Caption</p></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("skips low-contrast text clipped by a screen-reader-only class", () => {
    setContent(`
      <style>
        body { color: white; background: white }
        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          padding: 0;
          margin: -1px;
          overflow: hidden;
          clip: rect(0, 0, 0, 0);
          white-space: nowrap;
          border: 0;
        }
      </style>
      <span class="sr-only">Hidden caption</span>
      <span class="visible">Visible caption</span>
    `);
    expectViolations(colorContrast, document, { targets: [".visible"] });
  });
});

describe("gradient backgrounds", () => {
  it("accepts white text over a dark gradient painted on a white fallback", () => {
    // Regression for #21: the gradient paints over background-color, so the
    // white fallback color is not what shows behind the text.
    setContent(`
      <style>
        .hero {
          background-color: white;
          background-image: linear-gradient(rgb(19, 19, 39), rgb(40, 40, 80));
        }
        h1 { color: white }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("reports dark text over the same dark gradient", () => {
    setContent(`
      <style>
        .hero {
          background-color: white;
          background-image: linear-gradient(rgb(19, 19, 39), rgb(40, 40, 80));
        }
        h1 { color: #333 }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectViolations(colorContrast, document, { targets: ["h1"], contextMatches: /gradient/ });
  });

  it("reports white text when a translucent white layer lightens the dark gradient", () => {
    setContent(`
      <style>
        .hero {
          background-color: white;
          background-image: linear-gradient(rgb(19, 19, 39), rgb(40, 40, 80));
        }
        h1 { color: white; background: rgba(255, 255, 255, 0.8) }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectViolations(colorContrast, document, { targets: ["h1"], contextMatches: /gradient/ });
  });

  it("reports nested white text over an angled multi-stop light gradient", () => {
    setContent(`
      <style>
        body { background: black }
        .hero { background-image: linear-gradient(135deg, #fff 0%, #eee 50%, #fafafa 100%) }
        h1 { color: white }
      </style>
      <div class="hero"><div class="panel"><h1>Ship accessible software</h1></div></div>
    `);
    expectViolations(colorContrast, document, { targets: ["h1"], contextMatches: /gradient/ });
  });

  it("skips the underlying gradient when an image is painted over it", () => {
    setContent(`
      <style>
        body { background: black }
        .hero { background-image: linear-gradient(135deg, #fff 0%, #eee 50%, #fafafa 100%) }
        .panel { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='1' height='1'%3E%3Crect width='1' height='1'/%3E%3C/svg%3E") }
        h1 { color: white }
      </style>
      <div class="hero"><div class="panel"><h1>Ship accessible software</h1></div></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("uses the dark parent behind transparent gradient stops", () => {
    setContent(`
      <style>
        body { background: black }
        .hero { background-image: linear-gradient(rgba(255, 255, 255, 0), rgba(255, 255, 255, 0)) }
        h1 { color: white }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("reports white text over translucent black stops composited on white", () => {
    setContent(`
      <style>
        body { background: white }
        .hero { background-image: linear-gradient(rgba(0, 0, 0, 0.1), rgba(0, 0, 0, 0.15)) }
        h1 { color: white }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectViolations(colorContrast, document, {
      targets: ["h1"],
      contextMatches: /gradient.*1\.41:1/,
    });
  });
});

describe("modern color syntax", () => {
  it("accepts white text on a dark oklch() background", () => {
    // Regression for #23: an unparseable background-color was skipped, and the
    // ancestor walk continued to the white root default.
    setContent(`
      <style>
        body { background: white }
        .panel { background-color: oklch(0.2 0.03 280) }
        h1 { color: white }
      </style>
      <div class="panel"><h1>Ship accessible software</h1></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("reports near-white oklch() text on white", () => {
    setContent(`
      <style>p { color: oklch(0.95 0.01 250); background: white }</style>
      <p>Barely visible</p>
    `);
    expectViolations(colorContrast, document, { targets: ["p"] });
  });

  it("reports white text on a light oklch() gradient over black", () => {
    setContent(`
      <style>
        body { background: black }
        .hero { background-image: linear-gradient(oklch(0.95 0.01 250), oklch(0.98 0.01 250)) }
        h1 { color: white }
      </style>
      <div class="hero"><h1>Ship accessible software</h1></div>
    `);
    expectViolations(colorContrast, document, { targets: ["h1"], contextMatches: /gradient/ });
  });

  it("composites a half-transparent white oklch() background over black", () => {
    setContent(`
      <style>
        body { background: black }
        .panel { background-color: oklch(1 0 0 / 0.5) }
        p { color: white }
      </style>
      <div class="panel"><p>Caption</p></div>
    `);
    expectViolations(colorContrast, document, { targets: ["p"], contextMatches: /3\.95:1/ });
  });

  it("accepts white text on a dark display-p3 background", () => {
    setContent(`
      <style>
        body { background: white }
        .panel { background-color: color(display-p3 0.08 0.08 0.15) }
        h1 { color: white }
      </style>
      <div class="panel"><h1>Ship accessible software</h1></div>
    `);
    expectNoViolations(colorContrast, document);
  });

  it("accepts white text on a dark lab() background", () => {
    setContent(`
      <style>
        body { background: white }
        .panel { background-color: lab(12 3 -14) }
        h1 { color: white }
      </style>
      <div class="panel"><h1>Ship accessible software</h1></div>
    `);
    expectNoViolations(colorContrast, document);
  });
});

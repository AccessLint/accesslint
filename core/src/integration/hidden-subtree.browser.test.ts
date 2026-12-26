import { describe, it } from "vitest";
import { focusOrder } from "../rules/keyboard-accessible/focus-order";
import { headingOrder } from "../rules/navigable/heading-order";
import { region } from "../rules/landmarks/region";
import { noDuplicateBanner } from "../rules/landmarks/no-duplicate-banner";
import { bannerIsTopLevel } from "../rules/landmarks/banner-is-top-level";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { imageAltWords } from "../rules/text-alternatives/image-alt-words";
import { imageRedundantAlt } from "../rules/text-alternatives/image-redundant-alt";
import { setContent } from "./vitest-browser-helpers";

describe("keyboard-accessible/focus-order", () => {
  it("ignores a tab stop inside a hidden popup", () => {
    setContent(`
      <style>.popup { display:none }</style>
      <div class="popup"><div tabindex="0">Close</div></div>
    `);
    expectNoViolations(focusOrder, document);
  });

  it("reports the tab stop when the popup is shown", () => {
    setContent(`
      <style>.popup { display:block }</style>
      <div class="popup"><div tabindex="0">Close</div></div>
    `);
    expectViolations(focusOrder, document, { targets: ['[tabindex="0"]'] });
  });
});

describe("navigable/heading-order", () => {
  it("ignores a skipped heading level inside a hidden popup", () => {
    setContent(`
      <style>.popup { display:none }</style>
      <h1>Routes</h1><div class="popup"><h3>Join the list</h3></div>
    `);
    expectNoViolations(headingOrder, document);
  });

  it("reports the skipped heading level when the popup is shown", () => {
    setContent(`
      <style>.popup { display:block }</style>
      <h1>Routes</h1><div class="popup"><h3>Join the list</h3></div>
    `);
    expectViolations(headingOrder, document, { targets: ["h3"] });
  });

  it("reports a skipped level on a screen-reader-only heading", () => {
    setContent(`
      <style>
        .sr-only {
          position: absolute;
          width: 1px;
          height: 1px;
          overflow: hidden;
          clip: rect(0 0 0 0);
        }
      </style>
      <h1>Routes</h1><h3 class="sr-only">Join the list</h3>
    `);
    expectViolations(headingOrder, document, { targets: ["h3"] });
  });
});

describe("landmarks/region", () => {
  it("ignores a hidden popup outside main", () => {
    setContent(`
      <style>.popup { display:none }</style>
      <main>Routes</main><div class="popup">Sign up for updates</div>
    `);
    expectNoViolations(region, document);
  });

  it("reports the popup outside main when shown", () => {
    setContent(`
      <style>.popup { display:block }</style>
      <main>Routes</main><div class="popup">Sign up for updates</div>
    `);
    expectViolations(region, document, { targets: [".popup"] });
  });

  it("ignores a visible wrapper whose only content is hidden", () => {
    setContent(`
      <style>.popup { display:none }</style>
      <main>Routes</main>
      <div class="wrapper"><div class="popup">Sign up for updates</div></div>
    `);
    expectNoViolations(region, document);
  });

  it("reports the wrapper when its content is shown", () => {
    setContent(`
      <style>.popup { display:block }</style>
      <main>Routes</main>
      <div class="wrapper"><div class="popup">Sign up for updates</div></div>
    `);
    expectViolations(region, document, { targets: [".wrapper"] });
  });
});

describe("landmarks/no-duplicate-banner", () => {
  it("ignores a hidden alternate header", () => {
    setContent(`
      <style>.mobile-header { display:none }</style>
      <header>Site header</header><header class="mobile-header">Mobile header</header>
    `);
    expectNoViolations(noDuplicateBanner, document);
  });

  it("reports the alternate header when both headers are shown", () => {
    setContent(`
      <style>.mobile-header { display:block }</style>
      <header>Site header</header><header class="mobile-header">Mobile header</header>
    `);
    expectViolations(noDuplicateBanner, document, { targets: [".mobile-header"] });
  });
});

describe("landmarks/banner-is-top-level", () => {
  it("ignores a nested banner inside a hidden popup", () => {
    setContent(`
      <style>.popup { display:none }</style>
      <main><div class="popup"><div role="banner">Popup header</div></div></main>
    `);
    expectNoViolations(bannerIsTopLevel, document);
  });

  it("reports the nested banner when the popup is shown", () => {
    setContent(`
      <style>.popup { display:block }</style>
      <main><div class="popup"><div role="banner">Popup header</div></div></main>
    `);
    expectViolations(bannerIsTopLevel, document, { targets: ['[role="banner"]'] });
  });
});

describe("image alternatives", () => {
  it("reports only images exposed to assistive technology", () => {
    setContent(`
      <style>.collapsed { display:none }</style>
      <button class="collapsed"><img alt="Photo of Ava">Photo of Ava</button>
      <button inert><img alt="Photo of Ava">Photo of Ava</button>
      <button><img id="avatar" alt="Photo of Ava">Photo of Ava</button>
    `);
    expectViolations(imageAltWords, document, { targets: ["#avatar"] });
    expectViolations(imageRedundantAlt, document, { targets: ["#avatar"] });
  });
});

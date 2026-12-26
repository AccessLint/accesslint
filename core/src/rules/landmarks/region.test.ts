import { describe, it, expect } from "vitest";
import { expectViolations, expectNoViolations, makeDoc } from "../../test-helpers";
import { region } from "./region";

const RULE_ID = "landmarks/region";

describe(RULE_ID, () => {
  it("reports content outside landmarks", () => {
    expectViolations(region, "<div>Updates</div><main>Routes</main>", {
      targets: ["div"],
      ruleId: RULE_ID,
      impact: "moderate",
    });
  });

  it("accepts content inside landmarks", () => {
    expectNoViolations(
      region,
      "<header>Updates</header><main>Routes</main><footer>Contact</footer>",
    );
  });

  it("allows a skip link outside landmarks", () => {
    expectNoViolations(region, '<a href="#main">Skip to content</a><main id="main">Routes</main>');
  });

  it("ignores hidden content outside landmarks", () => {
    expectNoViolations(region, "<div hidden>Updates</div><main>Routes</main>");
  });

  it("ignores a hidden popup inside a visible wrapper", () => {
    expectNoViolations(
      region,
      '<main>Routes</main><div class="wrapper"><div style="display:none">Updates</div></div>',
    );
  });

  it("reports the visible wrapper when the popup is shown", () => {
    expectViolations(region, '<main>Routes</main><div class="wrapper"><div>Updates</div></div>', {
      targets: [".wrapper"],
    });
  });

  it("allows a wrapper around a landmark", () => {
    expectNoViolations(region, '<div class="wrapper"><main>Routes</main></div>');
  });

  it("ignores non-rendered head content misplaced in the body", () => {
    const doc = makeDoc(`<html><body>
      <title>Page title</title>
      <script>console.log("x")</script>
      <style>body { color: red }</style>
      <meta name="description" content="d">
      <link rel="canonical" href="/page">
      <template><p>Template content</p></template>
      <base href="/">
      <main>Routes</main>
    </body></html>`);
    // Guard the fixture: the parser must leave <title> in <body> for this to
    // exercise the malformed-markup case from the bug report.
    expect(doc.body.querySelector("title")).not.toBeNull();
    expectNoViolations(region, doc);
  });

  it("ignores a noscript element hidden by the stylesheet", () => {
    // Chrome gives <noscript> display:none whenever scripting is enabled, which
    // is the only way we evaluate a document. happy-dom ships no UA rule for it,
    // so the fixture supplies one; the rule reads computed style either way.
    expectNoViolations(
      region,
      `<head><style>noscript { display: none }</style></head><body>
        <noscript>Enable JavaScript</noscript>
        <main>Routes</main>
      </body>`,
    );
  });

  it("ignores a datalist outside the landmark", () => {
    expectNoViolations(
      region,
      `<datalist id="routes"><option value="Bus">Bus</option></datalist>
      <main><input list="routes"></main>`,
    );
  });

  it("reports only rendered content alongside a misplaced title", () => {
    expectViolations(
      region,
      "<html><body><title>Routes</title><div>Updates</div><main>Routes</main></body></html>",
      { targets: ["div"] },
    );
  });
});

import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { bannerIsTopLevel } from "./banner-is-top-level";
import { contentinfoIsTopLevel } from "./contentinfo-is-top-level";
import { mainIsTopLevel } from "./main-is-top-level";
import { complementaryIsTopLevel } from "./complementary-is-top-level";

describe("landmarks/banner-is-top-level", () => {
  it("reports a banner inside main", () => {
    expectViolations(bannerIsTopLevel, '<main><div role="banner">Site</div></main>', {
      targets: ['[role="banner"]'],
      impact: "moderate",
    });
  });

  it("accepts a top-level banner", () => {
    expectNoViolations(bannerIsTopLevel, '<div role="banner">Site</div>');
  });

  it("ignores a banner nested in a hidden subtree", () => {
    expectNoViolations(
      bannerIsTopLevel,
      '<main><div hidden><div role="banner">Site</div></div></main>',
    );
  });
});

describe("landmarks/contentinfo-is-top-level", () => {
  it("reports a contentinfo landmark inside an article", () => {
    expectViolations(
      contentinfoIsTopLevel,
      '<article><div role="contentinfo">Copyright</div></article>',
      {
        targets: ['[role="contentinfo"]'],
        impact: "moderate",
      },
    );
  });

  it("accepts a top-level contentinfo landmark", () => {
    expectNoViolations(contentinfoIsTopLevel, '<div role="contentinfo">Copyright</div>');
  });
});

describe("landmarks/main-is-top-level", () => {
  it("reports main inside an article", () => {
    expectViolations(mainIsTopLevel, "<article><main>Routes</main></article>", {
      targets: ["main"],
      impact: "moderate",
    });
  });

  it("accepts a top-level main", () => {
    expectNoViolations(mainIsTopLevel, "<main>Routes</main>");
  });

  it("reports main inside a named region", () => {
    expectViolations(mainIsTopLevel, '<section aria-label="Travel"><main>Routes</main></section>', {
      targets: ["main"],
    });
  });

  it("allows main inside an unnamed section", () => {
    expectNoViolations(mainIsTopLevel, "<section><main>Routes</main></section>");
  });
});

describe("landmarks/complementary-is-top-level", () => {
  it("reports an aside inside an article", () => {
    expectViolations(complementaryIsTopLevel, "<article><aside>Related</aside></article>", {
      targets: ["aside"],
      impact: "moderate",
    });
  });

  it("accepts a top-level aside", () => {
    expectNoViolations(complementaryIsTopLevel, "<aside>Related</aside>");
  });

  it("allows an aside directly inside main", () => {
    expectNoViolations(complementaryIsTopLevel, "<main><aside>Related</aside></main>");
  });

  it("allows an aside inside an unnamed section", () => {
    expectNoViolations(complementaryIsTopLevel, "<section><aside>Related</aside></section>");
  });
});

import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { noDuplicateBanner } from "./no-duplicate-banner";
import { noDuplicateContentinfo } from "./no-duplicate-contentinfo";
import { noDuplicateMain } from "./no-duplicate-main";

describe("landmarks/no-duplicate-banner", () => {
  it("reports the second visible top-level header", () => {
    expectViolations(noDuplicateBanner, "<header>Site</header><header>Mobile</header>", {
      targets: ["header:nth-of-type(2)"],
      impact: "moderate",
    });
  });

  it("accepts one site header", () => {
    expectNoViolations(noDuplicateBanner, "<header>Site</header>");
  });

  it("keeps an article header scoped to the article", () => {
    expectNoViolations(
      noDuplicateBanner,
      "<header>Site</header><article><header>News</header></article>",
    );
  });

  it("ignores a hidden alternate header", () => {
    expectNoViolations(noDuplicateBanner, "<header>Site</header><header hidden>Mobile</header>");
  });
});

describe("landmarks/no-duplicate-contentinfo", () => {
  it("reports the second visible top-level footer", () => {
    expectViolations(noDuplicateContentinfo, "<footer>Site</footer><footer>Mobile</footer>", {
      targets: ["footer:nth-of-type(2)"],
      impact: "moderate",
    });
  });

  it("accepts one site footer", () => {
    expectNoViolations(noDuplicateContentinfo, "<footer>Site</footer>");
  });
});

describe("landmarks/no-duplicate-main", () => {
  it("reports the second visible main", () => {
    expectViolations(noDuplicateMain, "<main>Routes</main><main>Archive</main>", {
      targets: ["main:nth-of-type(2)"],
      impact: "moderate",
    });
  });

  it("accepts a single main", () => {
    expectNoViolations(noDuplicateMain, "<main>Routes</main>");
  });

  it("ignores a hidden alternate main", () => {
    expectNoViolations(noDuplicateMain, "<main>Routes</main><main hidden>Archive</main>");
  });
});

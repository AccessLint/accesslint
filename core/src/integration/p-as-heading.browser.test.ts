import { describe, it } from "vitest";
import { pAsHeading } from "../rules/navigable/p-as-heading";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("navigable/p-as-heading", () => {
  it("reports bold text larger than the following paragraph's inherited size", () => {
    setContent(`
      <article style="font-size:16px">
        <p style="font-size:1.5em; font-weight:bold">Weekday service</p>
        <p>Buses leave the station every hour.</p>
      </article>
    `);
    expectViolations(pAsHeading, document, { targets: ["p:first-child"], impact: "serious" });
  });

  it("accepts bold text smaller than the following paragraph's inherited size", () => {
    setContent(`
      <article style="font-size:16px">
        <p style="font-size:0.75em; font-weight:bold">Weekday service</p>
        <p>Buses leave the station every hour.</p>
      </article>
    `);
    expectNoViolations(pAsHeading, document);
  });
});

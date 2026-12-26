import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { pAsHeading } from "./p-as-heading";

const RULE_ID = "navigable/p-as-heading";

describe(RULE_ID, () => {
  it("reports a bold 24px paragraph before regular 16px body text", () => {
    expectViolations(
      pAsHeading,
      `<p style="font-size:24px; font-weight:bold">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
      {
        targets: ["p:first-child"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
  });

  it("accepts a bold 12px paragraph before regular 16px body text", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-size:12px; font-weight:bold">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("accepts a bold paragraph matching the size of larger body text", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-size:24px; font-weight:bold">Weekday service</p>
      <p style="font-size:24px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("reports a bold paragraph larger than its smaller body text", () => {
    expectViolations(
      pAsHeading,
      `<p style="font-size:16px; font-weight:bold">Weekday service</p>
      <p style="font-size:12px; font-weight:normal">Buses leave the station every hour.</p>`,
      { targets: ["p:first-child"] },
    );
  });

  it("accepts a large paragraph without bold styling", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-size:24px">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("reports a bold paragraph with a heading class", () => {
    expectViolations(
      pAsHeading,
      `<p class="heading" style="font-weight:bold">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
      { targets: ["p:first-child"] },
    );
  });

  it("accepts bold text alone", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-weight:bold">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("accepts a long paragraph even without final punctuation", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-size:24px; font-weight:bold">Bus routes serving the north and south entrances to the park</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("accepts a short sentence ending in punctuation", () => {
    expectNoViolations(
      pAsHeading,
      `<p style="font-size:24px; font-weight:bold">Weekday service.</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });

  it("ignores a styled paragraph without following content", () => {
    expectNoViolations(
      pAsHeading,
      '<p style="font-size:24px; font-weight:bold">Weekday service</p>',
    );
  });

  it("ignores a hidden paragraph styled as a heading", () => {
    expectNoViolations(
      pAsHeading,
      `<p aria-hidden="true" style="font-size:24px; font-weight:bold">Weekday service</p>
      <p style="font-size:16px; font-weight:normal">Buses leave the station every hour.</p>`,
    );
  });
});

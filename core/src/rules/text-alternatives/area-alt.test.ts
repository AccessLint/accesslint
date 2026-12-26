import { describe, expect, it } from "vitest";
import { areaAlt } from "./area-alt";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/area-alt";

describe(RULE_ID, () => {
  it("reports an unnamed image map link and suggests adding alt", () => {
    const [violation] = expectViolations(
      areaAlt,
      '<map name="nav"><area shape="default" href="/home"></map>',
      { targets: ["area"], ruleId: RULE_ID, impact: "critical" },
    );
    expect(violation.fix).toMatchObject({ type: "add-attribute", attribute: "alt" });
  });

  it("accepts an image map link named by alt text", () => {
    expectNoViolations(
      areaAlt,
      '<map name="nav"><area shape="default" href="/home" alt="Home"></map>',
    );
  });

  it("reports both unnamed areas and leaves the named area alone", () => {
    expectViolations(
      areaAlt,
      `<map name="nav">
        <area shape="rect" coords="0,0,50,50" href="/home">
        <area shape="rect" coords="50,0,100,50" href="/about" alt="About">
        <area shape="rect" coords="100,0,150,50" href="/help" alt="">
      </map>`,
      { targets: ['area[href="/home"]', 'area[href="/help"]'] },
    );
  });

  it("accepts an image map link named by aria-label", () => {
    expectNoViolations(
      areaAlt,
      '<map name="nav"><area shape="default" href="/home" aria-label="Home"></map>',
    );
  });

  it("accepts an image map link named by aria-labelledby", () => {
    expectNoViolations(
      areaAlt,
      `<span id="home-label">Home</span>
      <map name="nav"><area shape="default" href="/home" aria-labelledby="home-label"></map>`,
    );
  });

  it("ignores an area without an href", () => {
    expectNoViolations(areaAlt, '<map name="nav"><area shape="default"></map>');
  });

  it("ignores an image map link hidden with aria-hidden", () => {
    expectNoViolations(
      areaAlt,
      '<map name="nav"><area shape="default" href="/home" aria-hidden="true"></map>',
    );
  });
});

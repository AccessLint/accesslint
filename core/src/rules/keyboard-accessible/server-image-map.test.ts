import { describe, expect, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { serverImageMap } from "./server-image-map";

const RULE_ID = "keyboard-accessible/server-image-map";

describe(RULE_ID, () => {
  it("reports a server-side map and suggests removing ismap from the image", () => {
    const [violation] = expectViolations(
      serverImageMap,
      '<a href="/map"><img src="map.png" alt="Map" ismap></a>',
      {
        targets: ["img"],
        ruleId: RULE_ID,
        impact: "minor",
      },
    );
    expect(violation.fix).toEqual({ type: "remove-attribute", attribute: "ismap" });
  });

  it("accepts the linked image without ismap", () => {
    expectNoViolations(serverImageMap, '<a href="/map"><img src="map.png" alt="Map"></a>');
  });

  it("accepts a client-side image map", () => {
    expectNoViolations(
      serverImageMap,
      '<img src="map.png" alt="Map" usemap="#routes"><map name="routes"><area shape="default" href="/routes" alt="Routes"></map>',
    );
  });

  it("ignores a hidden server-side image map", () => {
    expectNoViolations(
      serverImageMap,
      '<a href="/map"><img src="map.png" alt="Map" ismap aria-hidden="true"></a>',
    );
  });

  it("reports both the linked image and image input with ismap", () => {
    expectViolations(
      serverImageMap,
      `<a href="/map"><img src="map.png" alt="Map" ismap></a>
      <img src="logo.png" alt="Company">
      <input type="image" src="routes.png" alt="Routes" ismap>`,
      { targets: ['img[src="map.png"]', 'input[type="image"]'] },
    );
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { makeDoc } from "../../test-helpers";
import { clearColorCaches, getEffectiveBackgroundColor, parseTextShadow } from "./color";

describe("getEffectiveBackgroundColor", () => {
  afterEach(clearColorCaches);

  it("composites a translucent background over its opaque parent", () => {
    // rgba(0,0,0,0.5) over white = rgb(128,128,128) approximately
    const doc = makeDoc(
      `<div style="background-color: white">
        <p style="background-color: rgba(0, 0, 0, 0.5)">Text</p>
      </div>`,
    );
    // 0*0.5 + 255*0.5 = 127.5 → rounded to 128
    expect(getEffectiveBackgroundColor(doc.querySelector("p")!)).toEqual([128, 128, 128]);
  });
});

// --- parseTextShadow unit tests ---

describe("parseTextShadow", () => {
  it("extracts the color and blur of a single shadow", () => {
    expect(parseTextShadow("rgb(0, 0, 0) 1px 1px 2px")).toEqual([{ color: [0, 0, 0], blur: 2 }]);
  });

  it("keeps each color paired with its blur across multiple shadows", () => {
    expect(parseTextShadow("rgb(255, 0, 0) 1px 1px 0px, rgb(0, 0, 255) 2px 2px 3px")).toEqual([
      { color: [255, 0, 0], blur: 0 },
      { color: [0, 0, 255], blur: 3 },
    ]);
  });

  it("returns null for an unparseable shadow", () => {
    expect(parseTextShadow("invalid-shadow")).toBeNull();
  });

  it("defaults an omitted blur to zero", () => {
    expect(parseTextShadow("rgb(0, 0, 0) 1px 1px")).toEqual([{ color: [0, 0, 0], blur: 0 }]);
  });
});

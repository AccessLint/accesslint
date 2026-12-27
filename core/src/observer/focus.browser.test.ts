import { describe, expect, it } from "vitest";
import { setContent } from "../integration/vitest-browser-helpers";
import { sampleFocus } from "./focus";
import { createObserver } from "./index";

describe("observing keyboard focus", () => {
  it("follows nested open shadow roots and identifies a cover inside the innermost root", async ({
    onTestFinished,
  }) => {
    setContent('<div id="host"></div>');
    const outer = document.querySelector("#host")!.attachShadow({ mode: "open" });
    outer.innerHTML = '<div id="panel"></div>';
    const inner = outer.querySelector("#panel")!.attachShadow({ mode: "open" });
    inner.innerHTML = '<button id="save">Save</button>';
    const observer = createObserver(document, { quietMs: 10 });
    onTestFinished(() => observer.close());
    expect(observer.preview()).toBeNull();
    inner.querySelector("button")!.focus();
    const preview = {
      selector: expect.stringMatching(/#host >>> #panel >>> #save$/),
      role: "button",
      name: "Save",
    };
    expect(observer.preview()).toEqual(preview);
    expect(await observer.observe(1)).toMatchObject({
      settled: true,
      focus: { ...preview, visibility: "visible" },
    });

    const cover = document.createElement("div");
    cover.id = "cover";
    cover.style.cssText = "position:fixed;inset:0;background:white";
    inner.append(cover);
    expect(await observer.observe(2)).toMatchObject({
      settled: true,
      comparedTo: 1,
      focus: {
        ...preview,
        visibility: "obscured",
        blocked: 9,
        samples: 9,
        obscuredBy: [expect.stringMatching(/#host >>> #panel >>> #cover$/)],
      },
    });
  });

  it("keeps frame focus uncertain and uses the frame viewport when sampling its document", () => {
    setContent('<iframe id="editor" width="120" height="80" title="Editor"></iframe>');
    const frame = document.querySelector("iframe")!.contentDocument!;
    frame.body.innerHTML = '<button style="position:fixed;left:160px;top:10px">Save</button>';
    frame.querySelector("button")!.focus({ preventScroll: true });
    expect(sampleFocus(document, false)).toMatchObject({
      selector: expect.stringMatching(/#editor$/),
      visibility: "uncertain",
    });
    expect(sampleFocus(frame, false)).toMatchObject({ role: "button", visibility: "offscreen" });
  });

  it("distinguishes an oversized intersecting target from one outside the viewport", () => {
    setContent('<button style="position:fixed;top:0;left:0;width:2000vw">Save</button>');
    const button = document.querySelector("button")!;
    button.focus({ preventScroll: true });
    expect(sampleFocus(document, false)?.visibility).toBe("uncertain");
    button.style.left = "110vw";
    expect(sampleFocus(document, false)?.visibility).toBe("offscreen");
  });

  it("reports only opaque obstruction and counts partially blocked points", () => {
    setContent(`
      <style>button, #cover { position:fixed; top:20px; left:20px; width:100px; height:40px }</style>
      <button>Save</button>
      <div id="cover"></div>
    `);
    const cover = document.getElementById("cover")!;
    document.querySelector("button")!.focus();
    expect(sampleFocus(document, false)?.visibility).toBe("uncertain");
    cover.style.backgroundColor = "white";
    cover.style.opacity = "0.5";
    expect(sampleFocus(document, false)?.visibility).toBe("uncertain");
    cover.style.opacity = "1";
    expect(sampleFocus(document, false)).toMatchObject({
      visibility: "obscured",
      bounds: [20, 20, 100, 40],
      blocked: 9,
      samples: 9,
      obscuredBy: [expect.stringMatching(/#cover$/)],
    });
    cover.style.width = "30px";
    expect(sampleFocus(document, false)).toMatchObject({
      visibility: "partial",
      blocked: 3,
      samples: 9,
    });
  });

  it("refreshes preview labels and reports solid outline contrast only for visible focus", async ({
    onTestFinished,
  }) => {
    setContent(`
      <div style="background:white;padding:10px">
        <button data-testid="save" style="outline:2px solid black">Save</button>
      </div>
    `);
    const observer = createObserver(document, { quietMs: 10, preferTestIds: true });
    onTestFinished(() => observer.close());
    const button = document.querySelector("button")!;
    button.focus();
    expect(observer.preview()).toEqual({
      selector: '[data-testid="save"]',
      name: "Save",
      role: "button",
    });
    button.setAttribute("aria-label", "x".repeat(150));
    expect(observer.preview()?.name).toBe("x".repeat(120));
    expect((await observer.observe(1)).focus).toMatchObject({
      visibility: "visible",
      outline: { color: "rgb(0, 0, 0)", background: "rgb(255, 255, 255)", ratio: 21 },
    });
    Object.defineProperty(button, "checkVisibility", { value: undefined });
    button.parentElement!.style.opacity = "0";
    const hidden = sampleFocus(document, false);
    expect(hidden?.visibility).toBe("hidden");
    expect(hidden?.outline).toBeUndefined();
  });
});

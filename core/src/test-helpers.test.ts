import { chai, describe, expect, it } from "vitest";
import { imgAlt } from "./rules/text-alternatives/img-alt";
import { expectViolations, makeDoc } from "./test-helpers";

describe("expectViolations", () => {
  it("matches targets by element identity regardless of selector spelling or order", () => {
    expectViolations(imgAlt, '<img src="first"><img alt="Logo"><img src="last">', {
      targets: ['[src="last"]', '[src="first"]'],
    });
  });

  it("rejects a missing finding", () => {
    expect(() => expectViolations(imgAlt, '<img alt="Logo">', { targets: ["img"] })).toThrow(
      chai.AssertionError,
    );
  });

  it("rejects an extra finding", () => {
    expect(() =>
      expectViolations(imgAlt, '<img id="first"><img id="last">', { targets: ["#first"] }),
    ).toThrow(chai.AssertionError);
  });

  it("rejects the wrong target even when the count matches", () => {
    expect(() =>
      expectViolations(imgAlt, '<img id="first"><img id="last" alt="Logo">', {
        targets: ["#last"],
      }),
    ).toThrow(chai.AssertionError);
  });

  it("rejects two reports for one target when two distinct targets were expected", () => {
    const doc = makeDoc('<img id="first"><img id="last">');
    const [first] = imgAlt.run(doc);
    const rule = { ...imgAlt, run: () => [first, first] };

    expect(() => expectViolations(rule, doc, { targets: ["#first", "#last"] })).toThrow(
      chai.AssertionError,
    );
  });

  it("checks the rule ID of later findings", () => {
    const doc = makeDoc('<img id="first"><img id="last">');
    const [first, last] = imgAlt.run(doc);
    const rule = { ...imgAlt, run: () => [first, { ...last, ruleId: "wrong-rule" }] };

    expect(() => expectViolations(rule, doc, { targets: ["#first", "#last"] })).toThrow(
      chai.AssertionError,
    );
  });

  it("rejects an element reference that disagrees with its selector", () => {
    const doc = makeDoc('<img id="first"><img id="last" alt="Logo">');
    const [first] = imgAlt.run(doc);
    const rule = { ...imgAlt, run: () => [{ ...first, element: doc.querySelector("#last")! }] };

    expect(() => expectViolations(rule, doc, { targets: ["#first"] })).toThrow(chai.AssertionError);
  });

  it("rejects an ambiguous selector even if the first match is the expected element", () => {
    const doc = makeDoc('<img id="first"><img id="last" alt="Logo">');
    const [first] = imgAlt.run(doc);
    const rule = { ...imgAlt, run: () => [{ ...first, selector: "img" }] };

    expect(() => expectViolations(rule, doc, { targets: ["#first"] })).toThrow(chai.AssertionError);
  });
});

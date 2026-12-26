import { describe, expect, it } from "vitest";
import { getSelector } from "../rules/utils/selector";
import { makeDoc } from "../test-helpers";

describe("getSelector", () => {
  it.each([
    ["line feed", "\n"],
    ["carriage return", "\r"],
    ["form feed", "\f"],
    ["double quote", '"'],
    ["backslash", "\\"],
  ])("resolves links and descendants when href contains a %s before hex digits", (_, char) => {
    const doc = makeDoc(
      '<nav><a href="abc"><span>First</span></a><a><span>Second</span></a></nav>',
    );
    const link = doc.querySelectorAll("a")[1];
    link.setAttribute("href", char + "abc");

    for (const target of [link, link.querySelector("span")!]) {
      const matches = doc.querySelectorAll(getSelector(target));
      expect(matches).toHaveLength(1);
      expect(matches[0]).toBe(target);
    }
  });
});

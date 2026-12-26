import { expect, it } from "vitest";
import { ariaValidAttr } from "../rules/aria/aria-valid-attr";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

it("replaces fixture styles and invalidates findings cached for the live document", () => {
  setContent('<style>button { display: none }</style><button aria-label="Save"></button>');
  expect(getComputedStyle(document.querySelector("button")!).display).toBe("none");
  expectNoViolations(ariaValidAttr, document);

  setContent('<button aria-labl="Save">Save</button>');
  expect(getComputedStyle(document.querySelector("button")!).display).not.toBe("none");
  expectViolations(ariaValidAttr, document, { targets: ["button"] });
});

import { describe, expect, it } from "vitest";
import { ariaHiddenFocus } from "../rules/aria/aria-hidden-focus";
import { ariaProhibitedAttr } from "../rules/aria/aria-prohibited-attr";
import { ariaValidAttrValue } from "../rules/aria/aria-valid-attr-value";
import { presentationRoleConflict } from "../rules/aria/presentation-role-conflict";
import { ariaDialogName } from "../rules/labels-and-names/aria-dialog-name";
import { clearAllCaches } from "../rules";
import { expectNoViolations, expectViolations } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

describe("ARIA checks in the current page state", () => {
  it("reports focusable children of display contents wrappers but skips boxless links", () => {
    setContent(`
      <style>.wrapper { display: contents }</style>
      <a class="wrapper" aria-hidden="true" href="/one"><span>One</span></a>
      <div aria-hidden="true">
        <a class="wrapper" href="/two"><span>Two</span></a>
      </div>
      <div class="wrapper" aria-hidden="true"><a id="three" href="/three">Three</a></div>
    `);
    for (const link of document.links) {
      link.focus();
      expect(document.activeElement === link).toBe(link.id === "three");
    }
    expectViolations(ariaHiddenFocus, document, { targets: ["#three"] });
  });

  it("skips both explicit and implicit roles hidden by stylesheets", () => {
    setContent(`
      <style>.collapsed { display: none } .hidden { visibility: hidden }</style>
      <div class="collapsed">
        <svg role="presentation" aria-label="Search"></svg>
        <img alt="" aria-label="Search">
        <div role="status" aria-disabled="true"></div>
      </div>
      <div class="hidden">
        <div role="generic" aria-label="Hidden"></div>
        <svg id="shown" style="visibility:visible" role="presentation" aria-label="Search"></svg>
      </div>
    `);
    expectViolations(ariaProhibitedAttr, document, { targets: ["#shown"] });
    expectViolations(presentationRoleConflict, document, { targets: ["#shown"] });
  });

  it("checks the summary before a disclosure opens and the rest once open", () => {
    setContent(`
      <details>
        <summary><div id="title" aria-label="Products">Menu</div></summary>
        <div id="body" aria-label="List">Items</div>
      </details>
    `);
    expectViolations(ariaProhibitedAttr, document, { targets: ["#title"] });
    document.querySelector("details")!.open = true;
    clearAllCaches();
    expectViolations(ariaProhibitedAttr, document, { targets: ["#title", "#body"] });
  });

  it("checks the active modal inside an inert ancestor and restores background checks on close", () => {
    setContent(`
      <div id="background" aria-label="Page">Content</div>
      <div inert>
        <dialog>
          <div id="active" aria-label="Page">Content</div>
          <div inert aria-label="Unavailable">Other content</div>
        </dialog>
      </div>
    `);
    const dialog = document.querySelector("dialog")!;
    dialog.showModal();
    expectViolations(ariaDialogName, document, { targets: ["dialog"] });
    expectViolations(ariaProhibitedAttr, document, { targets: ["#active"] });
    dialog.close();
    clearAllCaches();
    expectViolations(ariaProhibitedAttr, document, { targets: ["#background"] });
    expectNoViolations(ariaDialogName, document);
  });

  it("ignores an inert tab and dialog while retaining the active tab", () => {
    setContent(`
      <div inert>
        <button role="tab" aria-selected="true" aria-controls="one">One</button>
        <div role="dialog">Close</div>
        <a href="/" aria-hidden="true">Home</a>
      </div>
      <button id="active" role="tab" aria-selected="true" aria-controls="two">Two</button>
    `);
    expectViolations(ariaValidAttrValue, document, { targets: ["#active"] });
    expectNoViolations(ariaDialogName, document);
    expectNoViolations(ariaHiddenFocus, document);
  });

  it("keeps the top modal eligible when focus leaves stacked dialogs", () => {
    setContent(`
      <dialog aria-label="First"><button>Continue</button></dialog>
      <dialog id="second"><button>Close</button></dialog>
    `);
    const [first, second] = document.querySelectorAll("dialog");
    first.showModal();
    second.showModal();
    second.querySelector("button")!.blur();
    expectViolations(ariaDialogName, document, { targets: ["#second"] });
  });

  it("skips a hidden tab stop inside a closed disclosure", () => {
    setContent(`
      <details aria-hidden="true">
        <summary>Products</summary>
        <a href="/items">Items</a>
      </details>
    `);
    expectViolations(ariaHiddenFocus, document, { targets: ["summary"] });
  });

  it("keeps exposed labels on boxless and offscreen generic containers", () => {
    setContent(`
      <div id="boxless" style="display:contents" aria-label="Items">List</div>
      <div style="content-visibility:auto;margin-top:20000px">
        <div id="offscreen" aria-label="Products">Items</div>
      </div>
    `);
    expectViolations(ariaProhibitedAttr, document, { targets: ["#boxless", "#offscreen"] });
  });
});

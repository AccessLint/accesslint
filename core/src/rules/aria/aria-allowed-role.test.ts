import { describe, it } from "vitest";
import { expectViolations, expectNoViolations } from "../../test-helpers";
import { ariaAllowedRole } from "./aria-allowed-role";

const RULE_ID = "aria/aria-allowed-role";

describe(RULE_ID, () => {
  it("reports an unsupported heading role on a native button", () => {
    expectViolations(ariaAllowedRole, '<button role="heading">Notifications</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "minor",
      messageMatches: /heading/,
    });
  });

  it("accepts a switch role on a native button", () => {
    expectNoViolations(
      ariaAllowedRole,
      '<button role="switch" aria-checked="false">Notifications</button>',
    );
  });

  it("accepts fallback roles allowed on a button", () => {
    expectNoViolations(
      ariaAllowedRole,
      '<button role="switch checkbox" aria-checked="true">On</button>',
    );
  });

  it("skips unrecognized tokens before the button's implicit role", () => {
    expectNoViolations(ariaAllowedRole, '<button role="unknown button">Save</button>');
  });

  it("reports the first recognized role even if a later fallback is allowed", () => {
    expectViolations(ariaAllowedRole, '<button role="unknown heading button">Save</button>', {
      targets: ["button"],
      messageMatches: /Role "heading"/,
    });
  });

  it("ignores an unsupported heading role on a hidden button", () => {
    expectNoViolations(
      ariaAllowedRole,
      '<button role="heading" aria-hidden="true">Notifications</button>',
    );
  });

  it("accepts a heading role on a div", () => {
    expectNoViolations(ariaAllowedRole, '<div role="heading" aria-level="2">Notifications</div>');
  });

  it("reports an explicit role on metadata", () => {
    expectViolations(
      ariaAllowedRole,
      '<html><head><meta name="description" content="News" role="button"></head></html>',
      { targets: ["meta"] },
    );
  });

  it("reports an interactive role on an image with empty alt", () => {
    expectViolations(ariaAllowedRole, '<img alt="" role="button" src="icon.png">', {
      targets: ["img"],
    });
  });

  it("accepts a presentational role on an image with empty alt", () => {
    expectNoViolations(ariaAllowedRole, '<img alt="" role="presentation" src="icon.png">');
  });

  it("accepts a menu item role on a list item", () => {
    expectNoViolations(ariaAllowedRole, '<ul role="menu"><li role="menuitem">Save</li></ul>');
  });

  // Redundant-but-valid roles (implicit role == explicit role)
  it("accepts a button's own role", () => {
    expectNoViolations(ariaAllowedRole, '<button role="button">Notifications</button>');
  });

  it("accepts the link role on an anchor with an href", () => {
    expectNoViolations(ariaAllowedRole, '<a href="/" role="link">Home</a>');
  });

  it("accepts the navigation role on nav", () => {
    expectNoViolations(ariaAllowedRole, '<nav role="navigation"><a href="/">Home</a></nav>');
  });

  it("accepts a combobox role on a search input", () => {
    expectNoViolations(
      ariaAllowedRole,
      '<input type="search" role="combobox" aria-expanded="false" aria-controls="list1"><div id="list1" role="listbox"></div>',
    );
  });

  it("accepts a search input's own role", () => {
    expectNoViolations(ariaAllowedRole, '<input type="search" role="searchbox">');
  });

  it("reports an unsupported button role on a search input", () => {
    expectViolations(ariaAllowedRole, '<input type="search" role="button">', {
      targets: ["input"],
      messageMatches: /button/,
    });
  });
});

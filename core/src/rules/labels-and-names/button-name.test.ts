import { describe, expect, it } from "vitest";
import { buttonName } from "./button-name";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/button-name";

describe(RULE_ID, () => {
  it("reports an empty button and suggests adding text", () => {
    const [violation] = expectViolations(buttonName, "<button></button>", {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "critical",
    });
    expect(violation.fix).toMatchObject({ type: "add-text-content" });
  });

  it("accepts a button named by its text", () => {
    expectNoViolations(buttonName, "<button>Save</button>");
  });

  it("reports a button containing only whitespace", () => {
    expectViolations(buttonName, "<button>   </button>", { targets: ["button"] });
  });

  it("accepts a button named by an image's alt text", () => {
    expectNoViolations(buttonName, '<button><img src="delete.png" alt="Delete"></button>');
  });

  it("reports a button containing only an unnamed SVG", () => {
    expectViolations(buttonName, "<button><svg></svg></button>", { targets: ["button"] });
  });

  it("accepts a button named by its SVG's aria-label", () => {
    expectNoViolations(buttonName, '<button><svg aria-label="Close"></svg></button>');
  });

  it("reports a button whose only text is hidden from assistive technology", () => {
    expectViolations(buttonName, '<button><span aria-hidden="true">×</span></button>', {
      targets: ["button"],
    });
  });

  it("accepts a button with visible text beside a hidden icon", () => {
    expectNoViolations(buttonName, '<button><span aria-hidden="true">×</span> Close</button>');
  });

  it("accepts a title as a fallback button name", () => {
    expectNoViolations(buttonName, '<button title="Save"></button>');
  });

  it("accepts a button named by aria-labelledby", () => {
    expectNoViolations(
      buttonName,
      '<span id="label">Save</span><button aria-labelledby="label"></button>',
    );
  });

  it("reports a button whose label reference is unresolved", () => {
    expectViolations(buttonName, '<button aria-labelledby="label"></button>', {
      targets: ["button"],
    });
  });

  it("reports an unnamed button role", () => {
    expectViolations(buttonName, '<div role="button"></div>', { targets: ["div"] });
  });

  it("accepts a button role named by aria-label", () => {
    expectNoViolations(buttonName, '<div role="button" aria-label="Save"></div>');
  });
});

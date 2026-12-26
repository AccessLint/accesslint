import { describe, it } from "vitest";
import { expectNoViolations, expectViolations } from "../../test-helpers";
import { accesskeys } from "./accesskeys";

const RULE_ID = "keyboard-accessible/accesskeys";

describe(RULE_ID, () => {
  it("reports the second button and identifies the duplicate access key", () => {
    expectViolations(
      accesskeys,
      '<button accesskey="s">Save</button><button accesskey="s">Send</button>',
      {
        targets: ["button:nth-of-type(2)"],
        ruleId: RULE_ID,
        impact: "serious",
        messageMatches: /"s"/,
      },
    );
  });

  it("accepts distinct access keys", () => {
    expectNoViolations(
      accesskeys,
      '<button accesskey="s">Save</button><button accesskey="d">Send</button>',
    );
  });

  it("ignores a hidden duplicate", () => {
    expectNoViolations(
      accesskeys,
      '<button accesskey="s">Save</button><button accesskey="s" aria-hidden="true">Send</button>',
    );
  });

  it("treats upper and lower case as the same key", () => {
    expectViolations(
      accesskeys,
      '<button accesskey="S">Save</button><button accesskey="s">Send</button>',
      {
        targets: ["button:nth-of-type(2)"],
      },
    );
  });
});

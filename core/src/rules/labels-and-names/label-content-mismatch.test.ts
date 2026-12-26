import { describe, expect, it } from "vitest";
import { labelContentMismatch } from "./label-content-mismatch";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "labels-and-names/label-content-mismatch";

describe(RULE_ID, () => {
  it("reports a button whose name omits its visible word", () => {
    const [violation] = expectViolations(
      labelContentMismatch,
      '<button aria-label="Send email">Submit</button>',
      { targets: ["button"], ruleId: RULE_ID, impact: "serious" },
    );
    expect(violation.fix).toMatchObject({ type: "suggest" });
  });

  it("accepts a button name that includes its visible word", () => {
    expectNoViolations(labelContentMismatch, '<button aria-label="Submit form">Submit</button>');
  });

  it("accepts a button named solely by its text", () => {
    expectNoViolations(labelContentMismatch, "<button>Submit</button>");
  });

  it("compares names without regard to case", () => {
    expectNoViolations(labelContentMismatch, '<button aria-label="SUBMIT">Submit</button>');
  });

  it("collapses whitespace between words while comparing names", () => {
    expectNoViolations(labelContentMismatch, '<button aria-label="Go   to">Go to</button>');
  });

  it("ignores punctuation separating the same words", () => {
    expectNoViolations(labelContentMismatch, '<button aria-label="Go, to">Go to</button>');
  });

  it("reports a button named 'Submit' when its label says 'Submit now'", () => {
    expectViolations(labelContentMismatch, '<button aria-label="Submit">Submit now</button>', {
      targets: ["button"],
      ruleId: RULE_ID,
      impact: "serious",
    });
  });

  it("accepts the complete name 'Submit now'", () => {
    expectNoViolations(labelContentMismatch, '<button aria-label="Submit now">Submit now</button>');
  });

  it("reports a button whose name omits 'selected' from 'Delete selected files'", () => {
    expectViolations(
      labelContentMismatch,
      '<button aria-label="Delete files">Delete selected files</button>',
      {
        targets: ["button"],
        ruleId: RULE_ID,
        impact: "serious",
      },
    );
  });

  it("accepts the complete name 'Delete selected files'", () => {
    expectNoViolations(
      labelContentMismatch,
      '<button aria-label="Delete selected files">Delete selected files</button>',
    );
  });

  it("reports a visible word found only inside another word in the name", () => {
    expectViolations(labelContentMismatch, '<button aria-label="Saved items">Save</button>', {
      targets: ["button"],
    });
  });

  it("reports a name that separates the words in a visible label", () => {
    expectViolations(
      labelContentMismatch,
      '<button aria-label="Save all items">Save items</button>',
      {
        targets: ["button"],
      },
    );
  });

  it("accepts the complete visible label between additional words", () => {
    expectNoViolations(
      labelContentMismatch,
      '<button aria-label="Please save items now">Save items</button>',
    );
  });

  it("treats a hyphen and a space as the same separator", () => {
    expectNoViolations(labelContentMismatch, '<a href="/login" aria-label="Sign-in">Sign in</a>');
  });

  it("reports a link whose accessible name omits the visible destination", () => {
    expectViolations(labelContentMismatch, '<a href="/" aria-label="Start page">Home</a>', {
      targets: ["a"],
    });
  });

  it("accepts a link whose name includes the visible destination", () => {
    expectNoViolations(labelContentMismatch, '<a href="/" aria-label="Home page">Home</a>');
  });

  it("reports a submit button whose aria-label replaces its visible value", () => {
    expectViolations(
      labelContentMismatch,
      '<input type="submit" value="Submit" aria-label="Cancel">',
      {
        targets: ["input"],
      },
    );
  });

  it("ignores a submit button without an ARIA name override", () => {
    expectNoViolations(labelContentMismatch, '<input type="submit" value="Submit">');
  });

  it("reports a field whose name omits part of its associated label", () => {
    const [violation] = expectViolations(
      labelContentMismatch,
      `<label for="email">Email address</label>
      <input id="email" type="email" aria-label="Enter your contact email">`,
      { targets: ["#email"] },
    );
    expect(violation.message).toContain('"Email address"');
    expect(violation.message).toContain('"Enter your contact email"');
  });

  it("accepts a field whose name contains its associated label", () => {
    expectNoViolations(
      labelContentMismatch,
      `<label for="email">Email address</label>
      <input id="email" type="email" aria-label="Enter your email address">`,
    );
  });

  it("ignores a mismatched button hidden with aria-hidden", () => {
    expectNoViolations(
      labelContentMismatch,
      '<button aria-label="Send email" aria-hidden="true">Submit</button>',
    );
  });

  it("excludes style text from a link's visible label", () => {
    expectNoViolations(
      labelContentMismatch,
      `<a href="/video" aria-label="Play feature">
        Play<style>video::cue { color: white; font-family: sans-serif; }</style>
      </a>`,
    );
  });

  it("ignores deeply nested style text in a link without visible words", () => {
    expectNoViolations(
      labelContentMismatch,
      `<a href="/video" aria-label="Watch video">
        <div><div><style>video::cue { color: white; }</style><video></video></div></div>
      </a>`,
    );
  });

  it("excludes script text from a button's visible label", () => {
    expectNoViolations(
      labelContentMismatch,
      '<button aria-label="Play video">Play<script type="application/json">{"status":"ready"}</script></button>',
    );
  });

  it("ignores the SVG title inside an icon button", () => {
    expectNoViolations(
      labelContentMismatch,
      '<button aria-label="Close"><svg><title>Cross</title></svg></button>',
    );
  });

  it("accepts a single meaningful word beside a decorative glyph", () => {
    expectNoViolations(
      labelContentMismatch,
      '<a href="/deploy" aria-label="Deploy on Vercel"><span>▲</span><span>Deploy</span></a>',
    );
  });

  // A card link wraps its title alongside author, date, and category tags. The
  // title is the label a voice-control user speaks; the rest is not.
  it("accepts a card title with a trailing comma regardless of the number of tags", () => {
    expectNoViolations(
      labelContentMismatch,
      `<a href="/rivers" aria-label="The Shape of Quiet Rivers, ">
        <h3>The Shape of Quiet Rivers</h3>
        <span>Field Notes</span><span>May 29, 2026</span>
        <span>Essays</span>
      </a>
      <a href="/rivers/video" aria-label="The Shape of Quiet Rivers, ">
        <h3>The Shape of Quiet Rivers</h3>
        <span>Field Notes</span><span>May 29, 2026</span>
        <span>Essays</span><span>Talks</span><span>Video</span><span>Interviews</span>
      </a>`,
    );
  });

  it("accepts a card name containing the heading with extra words", () => {
    expectNoViolations(
      labelContentMismatch,
      `<a href="/post" aria-label="Read more: Widget Review">
        <h3>Widget Review</h3>
        <p>Daily market updates</p>
      </a>`,
    );
  });

  it("reports a card whose name omits the heading", () => {
    expectViolations(
      labelContentMismatch,
      `<a href="/post" aria-label="Read more">
        <h3>Widget Review</h3>
        <p>Daily market updates</p>
      </a>`,
      { targets: ["a"] },
    );
  });

  it("reports a partial match on a card without a heading", () => {
    expectViolations(
      labelContentMismatch,
      `<a href="/post" aria-label="Read more: Widget Review">
        <span>Widget Review</span>
        <p>Daily market updates</p>
      </a>`,
      { targets: ["a"] },
    );
  });

  it("quotes normalized names and keeps adjacent visible words separate", () => {
    const [violation] = expectViolations(
      labelContentMismatch,
      `<button aria-label="  Send   the form  ">
        <span>Submit</span><span>now</span>
      </button>`,
      { targets: ["button"] },
    );
    expect(violation.message).toContain('"Send the form"');
    expect(violation.message).toContain('"Submit now"');
  });
});

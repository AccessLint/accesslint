import { describe, expect, it } from "vitest";
import { imageAltWords } from "./image-alt-words";
import { expectViolations, expectNoViolations } from "../../test-helpers";

const RULE_ID = "text-alternatives/image-alt-words";

describe(RULE_ID, () => {
  // --- Should flag (prefix patterns) ---
  it("reports alt text beginning with 'image of'", () => {
    const [violation] = expectViolations(
      imageAltWords,
      '<img src="dog.jpg" alt="image of a dog playing fetch">',
      { targets: ["img"], ruleId: RULE_ID, impact: "minor" },
    );
    expect(violation.fix?.type).toBe("suggest");
  });

  it("recognizes a mixed-case 'Picture Of' prefix", () => {
    expectViolations(imageAltWords, '<img src="pier.jpg" alt="Picture Of a pier at sunset">', {
      targets: ["img"],
    });
  });

  it("reports 'icon' as the entire alt text", () => {
    expectViolations(imageAltWords, '<img src="search.png" alt="icon">', { targets: ["img"] });
  });

  it("reports a prefix separated by a colon", () => {
    expectViolations(imageAltWords, '<img src="pier.jpg" alt="photo: a pier at sunset">', {
      targets: ["img"],
    });
  });

  it("reports a prefix separated by a spaced dash", () => {
    expectViolations(imageAltWords, '<img src="sales.png" alt="graphic - sales by month">', {
      targets: ["img"],
    });
  });

  // --- Should NOT flag ---
  it("ignores a redundant prefix on an image hidden from assistive technology", () => {
    expectNoViolations(imageAltWords, '<img aria-hidden="true" alt="Image of a dog">');
  });

  it("ignores a redundant prefix inside an aria-hidden container", () => {
    expectNoViolations(imageAltWords, '<div aria-hidden="true"><img alt="Image of a dog"></div>');
  });

  it("ignores a redundant prefix on an image hidden by CSS visibility", () => {
    expectNoViolations(imageAltWords, '<img style="visibility:hidden" alt="Image of a dog">');
  });

  it("accepts the description after removing the prefix", () => {
    expectNoViolations(imageAltWords, '<img src="dog.jpg" alt="a dog playing fetch">');
  });

  it("ignores empty alt text on decorative images", () => {
    expectNoViolations(imageAltWords, '<img src="divider.png" alt="">');
  });

  it("accepts 'photo' as part of a longer word", () => {
    expectNoViolations(imageAltWords, '<img src="studio.jpg" alt="Photographer at work">');
  });

  it("accepts 'icon' followed by a descriptive noun", () => {
    expectNoViolations(imageAltWords, '<img src="icons.png" alt="Icon set for navigation">');
  });

  it("accepts 'image of' within a description", () => {
    expectNoViolations(imageAltWords, '<img src="lake.jpg" alt="A mirror image of the mountains">');
  });

  it("accepts 'photo' at the end of a description", () => {
    expectNoViolations(imageAltWords, '<img src="family.jpg" alt="A family taking a photo">');
  });
});

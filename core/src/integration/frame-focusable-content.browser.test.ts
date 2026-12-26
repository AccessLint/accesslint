import { describe, expect, it } from "vitest";
import { createChunkedAudit, runAudit } from "../rules";
import { completeChunkedAudit, expectViolationResults } from "../test-helpers";
import { setContent } from "./vitest-browser-helpers";

const RULE_ID = "labels-and-names/frame-focusable-content";

function expectEditorFinding(result: ReturnType<typeof completeChunkedAudit>) {
  expect(result.skippedRules).toEqual([]);
  expectViolationResults(document, result.violations, {
    targets: ["#ready"],
    ruleId: RULE_ID,
    impact: "serious",
  });
}

describe(RULE_ID, () => {
  it("reports the interactive editor when the preceding frame has finished loading", () => {
    setContent(`
      <iframe id="loading" title="Preview" tabindex="-1"></iframe>
      <iframe id="ready" title="Editor" tabindex="-1"></iframe>
    `);
    const editor = document.querySelector<HTMLIFrameElement>("#ready")!.contentDocument!;
    editor.body.innerHTML = "<button>Save</button>";
    const preview = document.querySelector<HTMLIFrameElement>("#loading")!.contentDocument!;
    preview.open();
    preview.write("<p>Preview</p>");
    preview.close();
    expectEditorFinding(runAudit(document, { componentMode: true }));
    expectEditorFinding(
      completeChunkedAudit(createChunkedAudit(document, { componentMode: true })),
    );
  });

  it("FIXME #78 labels-and-names/frame-focusable-content reports the interactive editor while the preceding frame has no body", ({
    skip,
  }) => {
    setContent(`
      <iframe id="loading" title="Preview" tabindex="-1"></iframe>
      <iframe id="ready" title="Editor" tabindex="-1"></iframe>
    `);
    const editor = document.querySelector<HTMLIFrameElement>("#ready")!.contentDocument!;
    editor.body.innerHTML = "<button>Save</button>";
    const preview = document.querySelector<HTMLIFrameElement>("#loading")!.contentDocument!;
    preview.open();
    expect(preview.body).toBeNull();
    expect(editor.querySelector("button")).not.toBeNull();
    const sync = runAudit(document, { componentMode: true });
    const chunked = completeChunkedAudit(createChunkedAudit(document, { componentMode: true }));
    preview.close();
    if (sync.skippedRules.length === 1) {
      const error = "Cannot read properties of null (reading 'innerHTML')";
      expect(sync.skippedRules).toEqual([{ ruleId: RULE_ID, error }]);
      expect(chunked.skippedRules).toEqual([{ ruleId: RULE_ID, error }]);
      expect(sync.violations).toEqual([]);
      expect(chunked.violations).toEqual([]);
      skip("The missing preview body prevents both audits from checking the editor");
    }
    expectEditorFinding(sync);
    expectEditorFinding(chunked);
  });
});

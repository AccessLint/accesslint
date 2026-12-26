import { describe, expect, it } from "vitest";
import { createChunkedAudit, runAudit } from "../rules";
import { frameFocusableContent } from "../rules/labels-and-names/frame-focusable-content";
import { completeChunkedAudit, expectViolationResults, expectViolations } from "../test-helpers";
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
  it("reports only the frame with a reachable button after hidden content", () => {
    setContent(`
      <iframe id="preview" title="Preview" tabindex="-1"></iframe>
      <iframe id="editor" title="Editor" tabindex="-1"></iframe>
    `);
    const preview = document.querySelector<HTMLIFrameElement>("#preview")!.contentDocument!;
    preview.body.innerHTML = `
      <button hidden>Delete</button>
      <section style="display:none"><button>Copy</button></section>
      <div inert><button>Paste</button></div>
      <fieldset disabled><button>Undo</button></fieldset>
    `;
    const editor = document.querySelector<HTMLIFrameElement>("#editor")!.contentDocument!;
    editor.body.innerHTML = "<button hidden>Delete</button><button>Save</button>";
    expectViolations(frameFocusableContent, document, { targets: ["#editor"] });
  });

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

  it("reports the interactive editor while the preceding frame has no body", () => {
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
    expectEditorFinding(sync);
    expectEditorFinding(chunked);
  });

  it("checks the editor's srcdoc while its document has no body", () => {
    setContent(`
      <iframe id="ready" title="Editor" tabindex="-1" srcdoc="<button>Save</button>"></iframe>
    `);
    const editor = document.querySelector<HTMLIFrameElement>("#ready")!.contentDocument!;
    editor.open();
    expect(editor.body).toBeNull();
    const sync = runAudit(document, { componentMode: true });
    const chunked = completeChunkedAudit(createChunkedAudit(document, { componentMode: true }));
    editor.close();
    expectEditorFinding(sync);
    expectEditorFinding(chunked);
  });
});

// Test fixtures that reference external or root-relative stylesheets that
// can't be loaded in the test environment (page.setContent doesn't resolve
// external URLs or root-relative paths like /path/styles.css)
function usesExternalStylesheets(html: string): boolean {
  for (const [tag] of html.matchAll(/<link\s[^>]*>/gi)) {
    const rel = tag.match(/\srel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const tokens = (rel?.[1] ?? rel?.[2] ?? rel?.[3])?.toLowerCase().split(/\s+/);
    if (tokens?.includes("stylesheet") && /\shref\s*=\s*["']?(?:https?:\/\/|\/)/i.test(tag)) {
      return true;
    }
  }
  return false;
}

// Test fixtures that use Shadow DOM (attachShadow) — our tree walker
// doesn't descend into shadow roots, so these can't be tested statically
function usesShadowDom(html: string): boolean {
  return /\.\s*attachShadow\s*\(/.test(html);
}

export function exclusionReason(html: string) {
  if (usesExternalStylesheets(html)) return "external stylesheet";
  if (usesShadowDom(html)) return "Shadow DOM";
}

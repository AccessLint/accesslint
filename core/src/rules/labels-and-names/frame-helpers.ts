/** True when an iframe/frame is hidden and not exposed to assistive technology. */
export function isHiddenFrame(frame: Element): boolean {
  if (!(frame instanceof HTMLElement)) return false;
  // HTML hidden attribute (sets display:none via UA stylesheet, not inline style)
  if (frame.hidden) return true;
  // Inline style checks
  if (frame.style.display === "none") return true;
  if (frame.style.visibility === "hidden") return true;
  // Zero or 1×1 tracking pixel dimensions (attribute or inline style)
  const width = frame.getAttribute("width");
  const height = frame.getAttribute("height");
  return (width === "0" || width === "1") && (height === "0" || height === "1");
}

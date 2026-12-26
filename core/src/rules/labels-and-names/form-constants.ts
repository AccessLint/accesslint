import { getAccessibleTextContent, getLabelledByText } from "../utils/aria";

/** Selector for native labelable form elements, excluding button-type inputs and hidden inputs. */
export const NATIVE_LABELABLE_SELECTOR =
  'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]), textarea, select';

// Widget roles where text content is a valid accessible name ("name from content")
export const NAME_FROM_CONTENT_ROLES = new Set([
  "checkbox",
  "menuitemcheckbox",
  "menuitemradio",
  "radio",
  "switch",
]);

// Roles where text content is NOT a valid accessible name ("name from author")
export const NAME_FROM_AUTHOR_ROLES = new Set([
  "combobox",
  "listbox",
  "searchbox",
  "slider",
  "spinbutton",
  "textbox",
]);

function roleSelector(roles: ReadonlySet<string>): string {
  return Array.from(roles, (role) => `[role="${role}"]`).join(", ");
}

export const TOGGLE_FIELD_SELECTOR = roleSelector(NAME_FROM_CONTENT_ROLES);
export const INPUT_FIELD_SELECTOR = roleSelector(NAME_FROM_AUTHOR_ROLES);

export function findExplicitLabel(el: Element): HTMLLabelElement | null {
  if (!el.id) return null;
  return el.ownerDocument.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(el.id)}"]`);
}

/**
 * Find the <label> element associated with a labelable element,
 * either via `label[for=id]` or a wrapping `<label>`.
 */
export function findAssociatedLabel(el: Element): HTMLLabelElement | null {
  return findExplicitLabel(el) ?? el.closest("label");
}

export function hasAriaOrNativeLabel(input: Element): boolean {
  if (input.getAttribute("aria-label")?.trim() || getLabelledByText(input)) return true;

  // Check for associated <label>
  return Boolean(getAssociatedLabelText(input));
}

/**
 * Find the accessible text of the <label> associated with a labelable element.
 * Returns empty string if no label is found or label text is empty.
 */
export function getAssociatedLabelText(el: Element): string {
  const label = findAssociatedLabel(el);
  if (!label) return "";
  const text = getAccessibleTextContent(label).trim();
  if (text) return text;

  const parentLabel = el.closest("label");
  if (!parentLabel || parentLabel === label) return "";
  return getAccessibleTextContent(parentLabel).trim();
}

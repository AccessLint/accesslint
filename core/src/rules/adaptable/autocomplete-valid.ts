import { defineElementRule } from "../define-rule";
import { isComputedHidden } from "../utils/aria";

const VALID_AUTOCOMPLETE = new Set([
  "off",
  "on",
  "name",
  "honorific-prefix",
  "given-name",
  "additional-name",
  "family-name",
  "honorific-suffix",
  "nickname",
  "email",
  "username",
  "new-password",
  "current-password",
  "one-time-code",
  "organization-title",
  "organization",
  "street-address",
  "address-line1",
  "address-line2",
  "address-line3",
  "address-level4",
  "address-level3",
  "address-level2",
  "address-level1",
  "country",
  "country-name",
  "postal-code",
  "cc-name",
  "cc-given-name",
  "cc-additional-name",
  "cc-family-name",
  "cc-number",
  "cc-exp",
  "cc-exp-month",
  "cc-exp-year",
  "cc-csc",
  "cc-type",
  "transaction-currency",
  "transaction-amount",
  "language",
  "bday",
  "bday-day",
  "bday-month",
  "bday-year",
  "sex",
  "tel",
  "tel-country-code",
  "tel-national",
  "tel-area-code",
  "tel-local",
  "tel-extension",
  "impp",
  "url",
  "photo",
]);

// Contact-related fields that can be preceded by a contact type modifier
const CONTACT_FIELDS = new Set([
  "tel",
  "tel-country-code",
  "tel-national",
  "tel-area-code",
  "tel-local",
  "tel-extension",
  "email",
  "impp",
]);

const CONTACT_TYPES = new Set(["home", "work", "mobile", "fax", "pager"]);
const HINT_MODES = new Set(["shipping", "billing"]);

// WebAuthn credential type hint (allowed after the field name)
const CREDENTIAL_HINTS = new Set(["webauthn"]);

/**
 * Validate the autocomplete token structure per the HTML spec:
 * [section-*] [shipping|billing] [home|work|mobile|fax|pager] field-name [webauthn]
 */
function isValidAutocomplete(value: string): boolean {
  if (!value) return true; // empty is skipped
  const tokens = value.toLowerCase().split(/\s+/);

  // Optional section-* token
  if (tokens[0].startsWith("section-")) tokens.shift();

  // Optional hint mode (shipping/billing)
  if (HINT_MODES.has(tokens[0])) tokens.shift();

  // Optional contact type
  const hasContactType = CONTACT_TYPES.has(tokens[0]);
  if (hasContactType) tokens.shift();

  // Required: exactly one field name
  const field = tokens.shift();
  if (!field || !VALID_AUTOCOMPLETE.has(field)) return false;

  // If a contact type was used, the field must be contact-related
  if (hasContactType && !CONTACT_FIELDS.has(field)) return false;

  // Optional credential hint (e.g. "webauthn") after field name
  if (CREDENTIAL_HINTS.has(tokens[0])) tokens.shift();

  // Must have consumed all tokens
  return tokens.length === 0;
}

export const autocompleteValid = defineElementRule({
  id: "adaptable/autocomplete-valid",
  actRuleIds: ["73f2c2"],
  wcag: ["1.3.5"],
  level: "AA",
  fixability: "contextual",
  description: "Autocomplete attribute must use valid values from the HTML specification.",
  guidance:
    "The autocomplete attribute helps users fill forms by identifying input purposes. Use standard values like 'name', 'email', 'tel', 'street-address', 'postal-code', 'cc-number'. This benefits users with cognitive disabilities, motor impairments, and anyone using password managers or autofill. Check the HTML specification for the complete list of valid tokens.",
  applicable: (doc) =>
    doc.querySelector(
      'input[autocomplete]:not([autocomplete=""]), select[autocomplete]:not([autocomplete=""]), textarea[autocomplete]:not([autocomplete=""])',
    ) !== null,
  selector: "[autocomplete]",
  check(el) {
    // Skip hidden, disabled, and aria-disabled elements
    if (isComputedHidden(el)) return;
    if ("disabled" in el && el.disabled) return;
    if (el.getAttribute("aria-disabled") === "true") return;

    const value = el.getAttribute("autocomplete")!.trim();
    if (isValidAutocomplete(value)) return;

    return {
      impact: "serious",
      message: `Invalid autocomplete value "${value}".`,
    };
  },
});

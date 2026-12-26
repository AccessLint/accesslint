import type { Rule } from "../types";
import { createViolation } from "../define-rule";
import { isAriaHidden, getComputedRole, GLOBAL_ARIA_ATTRS } from "../utils/aria";
import { elementsWithAriaAttributes } from "./aria-attr-audit";

const GLOBAL_ONLY = new Set<string>();
const HEADER_ATTRIBUTES = new Set([
  "aria-colindex",
  "aria-colspan",
  "aria-disabled",
  "aria-errormessage",
  "aria-expanded",
  "aria-haspopup",
  "aria-invalid",
  "aria-readonly",
  "aria-required",
  "aria-rowindex",
  "aria-rowspan",
  "aria-selected",
  "aria-sort",
]);
const CHECKABLE_MENU_ITEM_ATTRIBUTES = new Set([
  "aria-checked",
  "aria-disabled",
  "aria-expanded",
  "aria-haspopup",
  "aria-posinset",
  "aria-setsize",
]);
const VALUE_ATTRIBUTES = new Set([
  "aria-valuemax",
  "aria-valuemin",
  "aria-valuenow",
  "aria-valuetext",
]);
const TEXT_FIELD_ATTRIBUTES = new Set([
  "aria-activedescendant",
  "aria-autocomplete",
  "aria-disabled",
  "aria-errormessage",
  "aria-haspopup",
  "aria-invalid",
  "aria-multiline",
  "aria-placeholder",
  "aria-readonly",
  "aria-required",
]);

// Role to allowed ARIA attributes mapping based on ARIA 1.2 spec
const ROLE_ALLOWED_ATTRS: Record<string, ReadonlySet<string>> = {
  alert: new Set(["aria-atomic", "aria-busy", "aria-live", "aria-relevant"]),
  alertdialog: new Set(["aria-describedby", "aria-modal"]),
  application: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-errormessage",
    "aria-expanded",
    "aria-haspopup",
    "aria-invalid",
  ]),
  article: new Set(["aria-posinset", "aria-setsize"]),
  banner: GLOBAL_ONLY,
  button: new Set(["aria-disabled", "aria-expanded", "aria-haspopup", "aria-pressed"]),
  cell: new Set(["aria-colindex", "aria-colspan", "aria-rowindex", "aria-rowspan"]),
  checkbox: new Set([
    "aria-checked",
    "aria-disabled",
    "aria-errormessage",
    "aria-expanded",
    "aria-invalid",
    "aria-readonly",
    "aria-required",
  ]),
  columnheader: HEADER_ATTRIBUTES,
  combobox: new Set([
    "aria-activedescendant",
    "aria-autocomplete",
    "aria-controls",
    "aria-disabled",
    "aria-errormessage",
    "aria-expanded",
    "aria-haspopup",
    "aria-invalid",
    "aria-readonly",
    "aria-required",
  ]),
  complementary: GLOBAL_ONLY,
  contentinfo: GLOBAL_ONLY,
  definition: GLOBAL_ONLY,
  dialog: new Set(["aria-describedby", "aria-modal"]),
  directory: GLOBAL_ONLY,
  document: new Set(["aria-expanded"]),
  feed: new Set(["aria-busy"]),
  figure: GLOBAL_ONLY,
  form: GLOBAL_ONLY,
  grid: new Set([
    "aria-activedescendant",
    "aria-colcount",
    "aria-disabled",
    "aria-multiselectable",
    "aria-readonly",
    "aria-rowcount",
  ]),
  gridcell: new Set([
    "aria-colindex",
    "aria-colspan",
    "aria-disabled",
    "aria-errormessage",
    "aria-expanded",
    "aria-haspopup",
    "aria-invalid",
    "aria-readonly",
    "aria-required",
    "aria-rowindex",
    "aria-rowspan",
    "aria-selected",
  ]),
  group: new Set(["aria-activedescendant", "aria-disabled"]),
  heading: new Set(["aria-level"]),
  img: GLOBAL_ONLY,
  link: new Set(["aria-disabled", "aria-expanded", "aria-haspopup"]),
  list: GLOBAL_ONLY,
  listbox: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-errormessage",
    "aria-expanded",
    "aria-invalid",
    "aria-multiselectable",
    "aria-orientation",
    "aria-readonly",
    "aria-required",
  ]),
  listitem: new Set(["aria-level", "aria-posinset", "aria-setsize"]),
  log: new Set(["aria-atomic", "aria-busy", "aria-live", "aria-relevant"]),
  main: GLOBAL_ONLY,
  marquee: GLOBAL_ONLY,
  math: GLOBAL_ONLY,
  menu: new Set(["aria-activedescendant", "aria-disabled", "aria-orientation"]),
  menubar: new Set(["aria-activedescendant", "aria-disabled", "aria-orientation"]),
  menuitem: new Set([
    "aria-disabled",
    "aria-expanded",
    "aria-haspopup",
    "aria-posinset",
    "aria-setsize",
  ]),
  menuitemcheckbox: CHECKABLE_MENU_ITEM_ATTRIBUTES,
  menuitemradio: CHECKABLE_MENU_ITEM_ATTRIBUTES,
  meter: VALUE_ATTRIBUTES,
  navigation: GLOBAL_ONLY,
  none: GLOBAL_ONLY,
  note: GLOBAL_ONLY,
  option: new Set([
    "aria-checked",
    "aria-disabled",
    "aria-posinset",
    "aria-selected",
    "aria-setsize",
  ]),
  paragraph: GLOBAL_ONLY,
  presentation: GLOBAL_ONLY,
  progressbar: VALUE_ATTRIBUTES,
  radio: new Set(["aria-checked", "aria-disabled", "aria-posinset", "aria-setsize"]),
  radiogroup: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-errormessage",
    "aria-invalid",
    "aria-orientation",
    "aria-readonly",
    "aria-required",
  ]),
  region: GLOBAL_ONLY,
  row: new Set([
    "aria-activedescendant",
    "aria-colindex",
    "aria-disabled",
    "aria-expanded",
    "aria-level",
    "aria-posinset",
    "aria-rowindex",
    "aria-selected",
    "aria-setsize",
  ]),
  rowgroup: GLOBAL_ONLY,
  rowheader: HEADER_ATTRIBUTES,
  scrollbar: new Set([
    "aria-controls",
    "aria-disabled",
    "aria-orientation",
    "aria-valuemax",
    "aria-valuemin",
    "aria-valuenow",
  ]),
  search: GLOBAL_ONLY,
  searchbox: TEXT_FIELD_ATTRIBUTES,
  separator: new Set([
    "aria-disabled",
    "aria-orientation",
    "aria-valuemax",
    "aria-valuemin",
    "aria-valuenow",
  ]),
  slider: new Set([
    "aria-disabled",
    "aria-errormessage",
    "aria-haspopup",
    "aria-invalid",
    "aria-orientation",
    "aria-readonly",
    "aria-valuemax",
    "aria-valuemin",
    "aria-valuenow",
    "aria-valuetext",
  ]),
  spinbutton: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-errormessage",
    "aria-invalid",
    "aria-readonly",
    "aria-required",
    "aria-valuemax",
    "aria-valuemin",
    "aria-valuenow",
    "aria-valuetext",
  ]),
  status: new Set(["aria-atomic", "aria-live", "aria-relevant"]),
  switch: new Set([
    "aria-checked",
    "aria-disabled",
    "aria-errormessage",
    "aria-invalid",
    "aria-readonly",
    "aria-required",
  ]),
  tab: new Set([
    "aria-disabled",
    "aria-expanded",
    "aria-haspopup",
    "aria-posinset",
    "aria-selected",
    "aria-setsize",
  ]),
  table: new Set(["aria-colcount", "aria-rowcount"]),
  tablist: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-multiselectable",
    "aria-orientation",
  ]),
  tabpanel: GLOBAL_ONLY,
  term: GLOBAL_ONLY,
  textbox: TEXT_FIELD_ATTRIBUTES,
  timer: new Set(["aria-atomic", "aria-live", "aria-relevant"]),
  toolbar: new Set(["aria-activedescendant", "aria-disabled", "aria-orientation"]),
  tooltip: GLOBAL_ONLY,
  tree: new Set([
    "aria-activedescendant",
    "aria-disabled",
    "aria-errormessage",
    "aria-invalid",
    "aria-multiselectable",
    "aria-orientation",
    "aria-required",
  ]),
  treegrid: new Set([
    "aria-activedescendant",
    "aria-colcount",
    "aria-disabled",
    "aria-errormessage",
    "aria-invalid",
    "aria-multiselectable",
    "aria-orientation",
    "aria-readonly",
    "aria-required",
    "aria-rowcount",
  ]),
  treeitem: new Set([
    "aria-checked",
    "aria-disabled",
    "aria-expanded",
    "aria-haspopup",
    "aria-level",
    "aria-posinset",
    "aria-selected",
    "aria-setsize",
  ]),
};

function candidates(doc: Document): Set<Element> {
  const elements = new Set<Element>(doc.querySelectorAll("[role]"));
  for (const element of elementsWithAriaAttributes(doc.body || doc.documentElement)) {
    elements.add(element);
  }
  return elements;
}

export const ariaAllowedAttr: Rule = {
  id: "aria/aria-allowed-attr",
  category: "aria",
  actRuleIds: ["5c01ea"],
  wcag: ["4.1.2"],
  level: "A",
  fixability: "mechanical",
  description: "ARIA attributes must be allowed for the element's role.",
  guidance:
    "Each ARIA role supports specific attributes. Using unsupported attributes creates confusion for assistive technologies. Check the ARIA specification for which attributes are valid for each role, or remove the attribute if it's not needed.",
  run(doc) {
    const violations = [];

    for (const el of candidates(doc)) {
      if (isAriaHidden(el)) continue;

      const role = getComputedRole(el);
      if (!role) continue;

      const allowedAttrs = ROLE_ALLOWED_ATTRS[role];
      if (!allowedAttrs) continue; // Unknown role handled by aria-roles rule

      for (const attr of el.attributes) {
        if (!attr.name.startsWith("aria-")) continue;
        if (GLOBAL_ARIA_ATTRS.has(attr.name) || allowedAttrs.has(attr.name)) continue;

        const allowed = allowedAttrs.size
          ? [...allowedAttrs].join(", ")
          : "none (only global ARIA attributes)";

        violations.push(
          createViolation(ariaAllowedAttr.id, el, {
            impact: "critical",
            message: `ARIA attribute "${attr.name}" is not allowed on role "${role}".`,
            context: `Attribute: ${attr.name}="${attr.value}", role: ${role}, allowed role-specific attributes: ${allowed}`,
            fix: { type: "remove-attribute", attribute: attr.name },
          }),
        );
      }
    }

    return violations;
  },
};

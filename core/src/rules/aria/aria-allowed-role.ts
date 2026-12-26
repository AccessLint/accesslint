import { defineElementRule } from "../define-rule";
import { getImplicitRole, isValidRole } from "../utils/aria";

// Elements that cannot have any role override
const NO_ROLE_ALLOWED = new Set([
  "base",
  "col",
  "colgroup",
  "head",
  "html",
  "keygen",
  "meta",
  "param",
  "script",
  "source",
  "style",
  "template",
  "title",
  "track",
]);

const PRESENTATION_ROLES = new Set(["none", "presentation"]);
const EMBEDDED_CONTENT_ROLES = new Set(["application", "document", "img", "none", "presentation"]);
const HEADING_ROLES = new Set(["doc-subtitle", "none", "presentation", "tab"]);
const LIST_ROLES = new Set([
  "directory",
  "group",
  "listbox",
  "menu",
  "menubar",
  "none",
  "presentation",
  "radiogroup",
  "tablist",
  "toolbar",
  "tree",
]);

type AllowedRoles = ReadonlySet<string> | "any" | "none";

// Map of elements to allowed roles (beyond implicit role)
const ELEMENT_ALLOWED_ROLES: Record<string, AllowedRoles> = {
  a: new Set([
    "button",
    "checkbox",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "switch",
    "tab",
    "treeitem",
    "link",
  ]),
  "a[href]": new Set([
    "button",
    "checkbox",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "switch",
    "tab",
    "treeitem",
  ]),
  abbr: "any",
  address: "any",
  article: new Set(["application", "document", "feed", "main", "none", "presentation", "region"]),
  aside: new Set([
    "doc-dedication",
    "doc-example",
    "doc-footnote",
    "doc-glossary",
    "doc-pullquote",
    "doc-tip",
    "feed",
    "none",
    "note",
    "presentation",
    "region",
    "search",
  ]),
  audio: new Set(["application"]),
  b: "any",
  bdi: "any",
  bdo: "any",
  blockquote: "any",
  body: "none",
  br: PRESENTATION_ROLES,
  button: new Set([
    "checkbox",
    "combobox",
    "link",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "slider",
    "switch",
    "tab",
  ]),
  canvas: "any",
  caption: "none",
  cite: "any",
  code: "any",
  data: "any",
  datalist: new Set(["listbox"]),
  dd: "none",
  del: "any",
  details: new Set(["group"]),
  dfn: "any",
  dialog: new Set(["alertdialog"]),
  div: "any",
  dl: new Set(["group", "list", "none", "presentation"]),
  dt: new Set(["listitem"]),
  em: "any",
  embed: EMBEDDED_CONTENT_ROLES,
  fieldset: new Set(["group", "none", "presentation", "radiogroup"]),
  figcaption: new Set(["group", "none", "presentation"]),
  figure: new Set(["doc-example", "none", "presentation"]),
  footer: new Set(["doc-footnote", "group", "none", "presentation"]),
  form: new Set(["none", "presentation", "search"]),
  h1: HEADING_ROLES,
  h2: HEADING_ROLES,
  h3: HEADING_ROLES,
  h4: HEADING_ROLES,
  h5: HEADING_ROLES,
  h6: HEADING_ROLES,
  header: new Set(["group", "none", "presentation"]),
  hgroup: "any",
  hr: new Set(["doc-pagebreak", "none", "presentation"]),
  i: "any",
  iframe: EMBEDDED_CONTENT_ROLES,
  img: "any", // Special handling needed for alt=""
  "img[alt='']": PRESENTATION_ROLES,
  input: "none", // Special handling for type
  "input[type=button]": new Set([
    "checkbox",
    "combobox",
    "link",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "option",
    "radio",
    "slider",
    "spinbutton",
    "switch",
    "tab",
  ]),
  "input[type=checkbox]": new Set(["button", "menuitemcheckbox", "option", "switch"]),
  "input[type=image]": new Set([
    "link",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "radio",
    "switch",
  ]),
  "input[type=radio]": new Set(["menuitemradio"]),
  "input[type=search]": new Set(["combobox", "searchbox"]),
  "input[type=text]": new Set(["combobox", "searchbox", "spinbutton"]),
  ins: "any",
  kbd: "any",
  label: "none",
  legend: "none",
  li: new Set([
    "doc-biblioentry",
    "doc-endnote",
    "menuitem",
    "menuitemcheckbox",
    "menuitemradio",
    "none",
    "option",
    "presentation",
    "radio",
    "separator",
    "tab",
    "treeitem",
  ]),
  main: "none",
  map: "none",
  mark: "any",
  menu: LIST_ROLES,
  meter: "none",
  nav: new Set([
    "doc-index",
    "doc-pagelist",
    "doc-toc",
    "menu",
    "menubar",
    "none",
    "presentation",
    "tablist",
  ]),
  noscript: "none",
  object: new Set(["application", "document", "img"]),
  ol: LIST_ROLES,
  optgroup: new Set(["group"]),
  option: "none",
  output: new Set(["status"]),
  p: "any",
  picture: "none",
  pre: "any",
  progress: "none",
  q: "any",
  rp: "any",
  rt: "any",
  ruby: "any",
  s: "any",
  samp: "any",
  section: new Set([
    "alert",
    "alertdialog",
    "application",
    "banner",
    "complementary",
    "contentinfo",
    "dialog",
    "doc-abstract",
    "doc-acknowledgments",
    "doc-afterword",
    "doc-appendix",
    "doc-bibliography",
    "doc-chapter",
    "doc-colophon",
    "doc-conclusion",
    "doc-credit",
    "doc-credits",
    "doc-dedication",
    "doc-endnotes",
    "doc-epigraph",
    "doc-epilogue",
    "doc-errata",
    "doc-example",
    "doc-foreword",
    "doc-glossary",
    "doc-index",
    "doc-introduction",
    "doc-notice",
    "doc-pagelist",
    "doc-part",
    "doc-preface",
    "doc-prologue",
    "doc-pullquote",
    "doc-qna",
    "doc-toc",
    "document",
    "feed",
    "group",
    "log",
    "main",
    "marquee",
    "navigation",
    "none",
    "note",
    "presentation",
    "region",
    "search",
    "status",
    "tabpanel",
  ]),
  select: new Set(["menu"]),
  small: "any",
  span: "any",
  strong: "any",
  sub: "any",
  summary: "none",
  sup: "any",
  svg: EMBEDDED_CONTENT_ROLES,
  table: "any",
  tbody: "any",
  td: "any",
  tfoot: "any",
  th: "any",
  thead: "any",
  time: "any",
  tr: "any",
  u: "any",
  ul: LIST_ROLES,
  var: "any",
  video: new Set(["application"]),
  wbr: PRESENTATION_ROLES,
};

function getAllowedRoles(el: Element): AllowedRoles {
  const tagName = el.tagName.toLowerCase();

  if (NO_ROLE_ALLOWED.has(tagName)) {
    return "none";
  }

  // Check specific element+attribute combinations first
  if (tagName === "a" && el.hasAttribute("href")) {
    return ELEMENT_ALLOWED_ROLES["a[href]"];
  }
  if (tagName === "img" && el.getAttribute("alt") === "") {
    return ELEMENT_ALLOWED_ROLES["img[alt='']"];
  }
  if (tagName === "input") {
    const type = el.getAttribute("type")?.toLowerCase() || "text";
    return ELEMENT_ALLOWED_ROLES[`input[type=${type}]`] ?? "none";
  }

  return ELEMENT_ALLOWED_ROLES[tagName] ?? "any";
}

export const ariaAllowedRole = defineElementRule({
  id: "aria/aria-allowed-role",
  wcag: ["4.1.2"],
  level: "A",
  fixability: "contextual",
  description: "ARIA role must be appropriate for the element.",
  guidance:
    "Not all ARIA roles can be applied to all HTML elements. Many elements have implicit roles (e.g., <header> is implicitly banner, <nav> is navigation, <main> is main). Adding an explicit role that matches the implicit role is redundant. Adding a conflicting role breaks semantics. Either remove the role attribute or use a different element.",
  selector: "[role]",
  check(el) {
    const roles = el.getAttribute("role")?.trim().toLowerCase();
    if (!roles) return;
    const role = roles.split(/\s+/).find(isValidRole) ?? roles;

    // Redundant roles (explicit role matches implicit) are valid per
    // ARIA-in-HTML spec — skip them.  E.g. <button role="button">,
    // <nav role="navigation">, <a href role="link">.
    if (role === getImplicitRole(el)) return;

    const allowed = getAllowedRoles(el);
    if (allowed === "any") return;
    if (allowed === "none") {
      return {
        impact: "minor",
        message: `Element <${el.tagName.toLowerCase()}> should not have an explicit role.`,
      };
    }

    if (allowed.has(role)) return;
    return {
      impact: "minor",
      message: `Role "${role}" is not allowed on element <${el.tagName.toLowerCase()}>.`,
    };
  },
});

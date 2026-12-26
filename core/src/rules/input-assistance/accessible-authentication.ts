import { defineElementRule } from "../define-rule";
import { isComputedHidden } from "../utils/aria";

export const accessibleAuthentication = defineElementRule({
  id: "input-assistance/accessible-authentication",
  wcag: ["3.3.8"],
  level: "AA",
  fixability: "mechanical",
  description:
    'Password inputs must not block password managers. Avoid autocomplete="off" and allow pasting.',
  guidance:
    'WCAG 2.2 SC 3.3.8 requires that authentication steps either avoid cognitive function tests or provide a mechanism to assist users. Password managers are a key assistive mechanism. Setting autocomplete="off" on password fields prevents password managers from filling credentials. Blocking paste via onpaste attributes prevents users from pasting stored passwords. Set autocomplete to "current-password" for login forms or "new-password" for registration/change-password forms, and do not block paste on password fields.',
  selector: 'input[type="password"]',
  check(el) {
    if (isComputedHidden(el)) return;
    if ((el as HTMLInputElement).disabled) return;
    if (el.getAttribute("aria-disabled") === "true") return;

    const autocomplete = el.getAttribute("autocomplete")?.trim().toLowerCase();

    if (autocomplete === "off") {
      return {
        impact: "critical",
        message: 'Password field has autocomplete="off" which blocks password managers.',
        fix: {
          type: "set-attribute",
          attribute: "autocomplete",
          value: "current-password",
        },
      };
    }

    // Check for paste-blocking attributes
    const onpaste = el.getAttribute("onpaste");
    if (!onpaste || !/return\s+false|preventDefault/.test(onpaste)) return;

    return {
      impact: "critical",
      message: "Password field blocks pasting, preventing password manager use.",
      fix: {
        type: "remove-attribute",
        attribute: "onpaste",
      },
    };
  },
});

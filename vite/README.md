# @accesslint/vite

[![npm version](https://badgen.net/npm/v/@accesslint/vite)](https://www.npmjs.com/package/@accesslint/vite)

Check the current page from the Vite DevTools dock or Chrome DevTools MCP. Both integrations load `@accesslint/core` on demand and audit the live DOM, so you can check an open dialog or a form after validation. The plugin runs only in the Vite dev server and adds nothing to production builds.

## Install

For the embedded dock, use Vite 8.3 or later. For Chrome DevTools MCP alone, see [MCP setup](#chrome-devtools-mcp).

```sh
npm install -D @accesslint/vite @vitejs/devtools
```

Add the plugin and enable DevTools in your ESM Vite config (`vite.config.mts`).

```ts
import accesslint from "@accesslint/vite";
import { defineConfig } from "vite";

export default defineConfig({
  devtools: { apply: "serve" },
  plugins: [accesslint()],
});
```

Start your dev server and open the app. Hover over the Vite icon, authorize the session if prompted, then click **AccessLint**. Open **Messages** to see each finding.

The AccessLint action in the [Vite DevTools dock](https://devtools.vite.dev/guide/) sends findings to Messages with their selectors, rule IDs and impact. Rechecking replaces the findings from the previous run on that page. Findings are shared with the local Vite DevTools server.

## Chrome DevTools MCP

With Vite 6 or later, run `npm install -D @accesslint/vite` and add `accesslint()` to your plugins as shown above. You can omit the `devtools` setting and `@vitejs/devtools` dependency. The plugin registers a page tool in HTML that Vite transforms.

Enable Chrome's [experimental third-party tools](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/third-party-developer-tools.md) in the MCP server arguments and restart the server.

```sh
npx -y chrome-devtools-mcp@latest --categoryExperimentalThirdParty=true
```

Open the dev URL in Chrome DevTools MCP. Look for `audit_accessibility` after navigation or call `list_3p_developer_tools`. Invoke `execute_3p_developer_tool` with the page ID and `toolName` set to `audit_accessibility`. It takes no further parameters and returns an array of findings.

```json
[
  {
    "ruleId": "labels-and-names/button-name",
    "message": "Button has no discernible text.",
    "selector": "#copy-link",
    "impact": "critical"
  }
]
```

Zero findings means the automated checks found no violations in the current state. Check keyboard interaction and screen reader behavior separately.

## Try the playground

From the root of the [AccessLint repository](https://github.com/AccessLint/accesslint), run

```sh
bun install
bunx turbo run build --filter=@accesslint/vite
bun run --cwd vite dev
```

Open [the playground](http://127.0.0.1:5194/) and hover over the Vite icon at the bottom of the page. If prompted, authorize Vite DevTools with the code in the terminal.

1. Click **AccessLint** in the dock. Open **Messages** to inspect the missing button name on `#copy-link`.
2. Close Messages and type **Copy link** in **Accessible name**. The playground applies the new `aria-label` to the live button.
3. Click **AccessLint** again. The count drops to zero. Choose **Reset** to repeat the demo.

# AccessLint

AccessLint helps you find accessibility issues as you build web pages and components. Check a component in a test, audit a page from the command line, or review a pull request with a coding assistant. Findings point to the affected elements and suggest fixes where possible.

Start with the [Core README](./core/README.md) for a first audit, or choose a package for your workflow.

## Packages

### [`@accesslint/core`](./core/README.md) [![npm version for @accesslint/core](https://img.shields.io/npm/v/@accesslint/core)](https://www.npmjs.com/package/@accesslint/core)

**Audit a document.** Use the JavaScript engine directly when you need the individual findings. In a test, call `runAudit(document)` before changing the page. In a browser extension, use `createChunkedAudit(document)` to give the browser time to handle input between batches.

### [`@accesslint/cli`](./cli/README.md) [![npm version for @accesslint/cli](https://img.shields.io/npm/v/@accesslint/cli)](https://www.npmjs.com/package/@accesslint/cli)

**Scan from the terminal.** Run `npx @accesslint/cli scan index.html` to check a local file. The CLI also accepts HTML from standard input and can audit a live URL.

### [`@accesslint/jest`](./jest/README.md) [![npm version for @accesslint/jest](https://img.shields.io/npm/v/@accesslint/jest)](https://www.npmjs.com/package/@accesslint/jest)

**Test a rendered component.** Add `@accesslint/jest` to `setupFilesAfterEnv`. After rendering a form in jsdom or happy-dom, use `expect(container).toBeAccessible()` to check it alongside your other Jest assertions.

### [`@accesslint/vitest`](./vitest/README.md) [![npm version for @accesslint/vitest](https://img.shields.io/npm/v/@accesslint/vitest)](https://www.npmjs.com/package/@accesslint/vitest)

**Check component states.** Add `@accesslint/vitest` to Vitest’s `setupFiles`. Call `expect(container).toBeAccessible()` before and after submitting a form to check both the initial view and the validation errors.

### [`@accesslint/playwright`](./playwright/README.md) [![npm version for @accesslint/playwright](https://img.shields.io/npm/v/@accesslint/playwright)](https://www.npmjs.com/package/@accesslint/playwright)

**Test a browser interaction.** Import `@accesslint/playwright` in a Playwright test. After opening a menu or signing in, run `await expect(page).toBeAccessible()`. To check just the navigation, use `await expect(page.locator("nav")).toBeAccessible()`.

### [`@accesslint/storybook-addon`](./storybook-addon/README.md) [![npm version for @accesslint/storybook-addon](https://img.shields.io/npm/v/@accesslint/storybook-addon)](https://www.npmjs.com/package/@accesslint/storybook-addon)

**Inspect a story.** Add `@accesslint/storybook-addon` to your Storybook configuration. Each story gets checked when it renders. Open the AccessLint panel and select **Highlight** to locate a reported element in the preview.

### [`@accesslint/mcp`](./mcp/README.md) [![npm version for @accesslint/mcp](https://img.shields.io/npm/v/@accesslint/mcp)](https://www.npmjs.com/package/@accesslint/mcp)

**Work with a coding assistant.** Connect your assistant to the AccessLint Model Context Protocol server with `npx @accesslint/mcp`. Ask it to check a page on localhost, fix an unnamed button, and scan the page again. The [Claude Code plugin](https://github.com/AccessLint/claude-marketplace) includes the server.

## Development

This is a [Turborepo](https://turbo.build/repo) monorepo using [Bun](https://bun.sh) workspaces.

```sh
bun install
bun run build
bun run test
```

See [RELEASING.md](./RELEASING.md) for how packages are published and why the order matters.

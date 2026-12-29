# AccessLint

AccessLint helps you find accessibility issues as you build web pages and components. Check a component in a test, audit a page from the command line, or review a pull request with a coding assistant. Findings point to the affected elements and suggest fixes where possible.

Start with the [Core README](./core/README.md) for a first audit, or choose a package for your workflow.

## Packages

### [`@accesslint/core`](./core/README.md)

**Audit a document.** Use the JavaScript engine directly when you need the individual findings. In a test, call `runAudit(document)` before changing the page. In a browser extension, use `createChunkedAudit(document)` to give the browser time to handle input between batches.

### [`@accesslint/cli`](./cli/README.md)

**Scan from the terminal.** Run `npx @accesslint/cli scan index.html` to check a local file. The CLI also accepts HTML from standard input and can audit a live URL.

### [`@accesslint/jest`](./jest/README.md)

**Test a rendered component.** Add `@accesslint/jest` to `setupFilesAfterEnv`. After rendering a form in jsdom or happy-dom, use `expect(container).toBeAccessible()` to check it alongside your other Jest assertions.

### [`@accesslint/vite`](./vite/README.md)

**Check a running app.** Open a dialog or trigger a validation error, then choose AccessLint in the Vite DevTools dock. Review findings in Messages and rerun the check after a fix. Chrome DevTools MCP can also [audit the same page](./vite/README.md#chrome-devtools-mcp).

### [`@accesslint/vitest`](./vitest/README.md)

**Check component states.** Add `@accesslint/vitest` to Vitest’s `setupFiles`. Call `expect(container).toBeAccessible()` before and after submitting a form to check both the initial view and the validation errors.

### [`@accesslint/playwright`](./playwright/README.md)

**Test a browser interaction.** Import `@accesslint/playwright` in a Playwright test. After opening a menu or signing in, run `await expect(page).toBeAccessible()`. To check just the navigation, use `await expect(page.locator("nav")).toBeAccessible()`.

### [`@accesslint/storybook-addon`](./storybook-addon/README.md)

**Inspect a story.** Add `@accesslint/storybook-addon` to your Storybook configuration. Each story gets checked when it renders. Open the AccessLint panel and select **Highlight** to locate a reported element in the preview.

## Using AccessLint with a coding assistant

The local `@accesslint/mcp` server is retired. Remove its `npx` entry from your MCP client. The [AccessLint skills plugin](https://github.com/AccessLint/skills#accesslint) uses the [CLI](./cli/README.md) for automated checks on files, development servers and live URLs.

```sh
npx -y @accesslint/cli scan http://localhost:3000 --format json
npx -y @accesslint/cli scan index.html --format json
npx -y @accesslint/cli scan --stdin --format json < index.html
```

For VoiceOver in Safari, add `https://mcp.accesslint.com/mcp` as a hosted MCP connector and [connect your AccessLint workspace](https://app.accesslint.com/settings/voiceover_workers/chat). The hosted connector has its own tools and cannot reuse your local Chrome session.

## Development

This is a [Turborepo](https://turbo.build/repo) monorepo using [Bun](https://bun.sh) workspaces.

```sh
bun install
bun run build
bun run test
```

See [RELEASING.md](./RELEASING.md) for how packages are published and why the order matters.

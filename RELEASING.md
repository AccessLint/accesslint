# Releasing

Each package publishes from its own tag. Pushing `mcp/v0.11.0` runs
`.github/workflows/publish-mcp.yml`, which builds, tests, pins dependencies,
and publishes to npm.

## Dependency versions and release order

Use `workspace:*` for local AccessLint dependencies. At publish time,
`scripts/prepare-publish.mjs` converts `@accesslint/core` to a range from
the workspace version up to the next major. Core `0.21.0` becomes
`>=0.21.0 <1.0.0`, allowing both patch and minor updates. Other AccessLint
dependencies stay pinned to exact versions.

Publish CLI before MCP and Vitest before the Storybook addon. The publish
check requires matching Core ranges when two packages share Core.
Existing npm releases retain their original pins.

Run the publish check locally before tagging to see what the workflow will see:

```sh
node scripts/prepare-publish.mjs mcp
git checkout mcp/package.json   # it rewrites in place
```

## Cutting a release

`core` has a script that does the whole dance:

```sh
bun run --filter=@accesslint/core release 0.22.0
```

For the others, by hand from a clean `origin/main`:

```sh
npm pkg set version=0.13.0 --workspace=@accesslint/cli
git commit -am "Release @accesslint/cli v0.13.0"
git push origin HEAD:main
git tag cli/v0.13.0 && git push origin cli/v0.13.0
```

Use `npm pkg set version`, not `npm version` — the latter exits 1 on this bun
workspace because it chokes on `workspace:*` while installing.

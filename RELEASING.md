# Releasing

Each package publishes from its own tag. For example, pushing `cli/v0.13.0` runs
`.github/workflows/publish-cli.yml` to build the CLI, pin its dependencies and publish it to npm.

## Order matters

Publish changed dependencies before their consumers. Release Core and Chrome
before the CLI when they change. Use each package's manifest to check its
workspace dependencies.

`scripts/prepare-publish.mjs` pins workspace dependencies to exact versions.
It rejects ranges and conflicting versions of the same AccessLint package.
For example, `^0.10.0` excludes fixes in `0.11.x`, as in [AccessLint/skills#8].

To check the CLI release from a clean checkout, run the following commands.
The script rewrites the manifest in place.

```sh
node scripts/prepare-publish.mjs cli
git restore cli/package.json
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

[AccessLint/skills#8]: https://github.com/AccessLint/skills/issues/8

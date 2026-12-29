import assert from "node:assert/strict";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, createServer } from "vite";
import accesslint from "@accesslint/vite";

const config = {
  configFile: false,
  root: fileURLToPath(new URL("./app", import.meta.url)),
  base: "/demo/",
  plugins: [accesslint()],
  logLevel: "error",
};

async function openApp(t) {
  const server = await createServer({ ...config, server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  return page;
}

test("discovers AccessLint and audits the current DOM on demand", async (t) => {
  const page = await openApp(t);
  const audit = () =>
    page.evaluate(async () => {
      const tools = [];
      const event = new CustomEvent("devtoolstooldiscovery");
      event.respondWith = (group) => tools.push(...group.tools);
      window.dispatchEvent(event);
      return { names: tools.map((tool) => tool.name), violations: await tools[0]?.execute({}) };
    });
  const result = await audit();
  assert.deepEqual(result.names, ["audit_accessibility"]);
  const unnamed = (v) => v.ruleId === "labels-and-names/button-name" && v.selector === "#save";
  assert.ok(result.violations.some(unnamed), JSON.stringify(result.violations));
  await page.locator("#save").evaluate((button) => (button.textContent = "Save"));
  assert.ok(!(await audit()).violations.some(unnamed));
});

test("the dock reports a critical issue and clears it after a fix", async (t) => {
  const page = await openApp(t);
  const entries = [];
  await config.plugins[0].devtools.setup({
    viteConfig: config,
    docks: { register: (entry) => entries.push(entry) },
  });
  const [dock] = entries;
  assert.equal(dock.type, "action");
  assert.ok(dock.action.importFrom.startsWith(config.base));

  const { before, after } = await page.evaluate(async (url) => {
    const { default: check } = await import(url);
    const visible = new Map();
    const messages = {
      add(entry) {
        const id = entry.id ?? Symbol();
        visible.set(id, entry);
        return {
          update: (patch) => visible.set(id, { ...visible.get(id), ...patch }),
          dismiss: () => visible.delete(id),
        };
      },
    };
    await check({ messages });
    const before = [...visible.values()];
    document.querySelector("#save").textContent = "Save";
    await check({ messages });
    return { before, after: [...visible.values()] };
  }, dock.action.importFrom);

  const finding = before.find((entry) => entry.elementPosition?.selector === "#save");
  assert.equal(finding?.level, "error");
  assert.deepEqual(finding.labels, ["labels-and-names/button-name", "critical"]);
  assert.equal(after.length, 1);
  assert.equal(after[0].level, "success");
  assert.match(after[0].message, /0 issues/);
});

test("leaves production HTML untouched", async () => {
  const output = await build({ ...config, build: { write: false } });
  assert.deepEqual(
    output.output.map((file) => file.fileName),
    ["index.html"],
  );
  assert.doesNotMatch(output.output[0].source, /accesslint/i);
});

import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { launchTemporary } from "@accesslint/chrome";
import CDP from "chrome-remote-interface";
import { expect, it, vi } from "vitest";
import { runLiveAudit } from "./cdp.js";

it.runIf(process.env.ACCESSLINT_TEST_CHROME === "1")(
  "leaves borrowed browser state intact after fresh, attached and interrupted scans",
  async () => {
    const browser = await launchTemporary();
    const server = createServer((_req, res) => {
      res.setHeader("Content-Type", "text/html");
      res.end('<html lang="en"><title>Fresh</title><main id="fresh">Fresh</main></html>');
    });
    try {
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/cart`;
      const { port } = browser;
      const original = await CDP.New({ port });
      const client = await CDP({ port, target: original.id });
      try {
        await client.Page.enable();
        await Promise.all([client.Page.loadEventFired(), client.Page.navigate({ url })]);
        await client.Runtime.evaluate({
          expression: "document.querySelector('main').id = 'borrowed'",
        });
        const ids = async () => (await CDP.List({ port })).map((tab) => tab.id).sort();
        const before = await ids();
        const options = { url, port, coreOptions: {}, waitTimeoutMs: 1000 };
        expect(await runLiveAudit({ ...options, selector: "#fresh" })).toMatchObject({ ok: true });
        expect(
          await runLiveAudit({ ...options, selector: "#borrowed", attachExisting: true }),
        ).toMatchObject({ ok: true });
        expect(
          await runLiveAudit({ ...options, url: url.slice(0, -2), attachExisting: true }),
        ).toMatchObject({ ok: false });
        expect(await ids()).toEqual(before);
        const controller = new AbortController();
        const scan = runLiveAudit({ ...options, selector: "#never", signal: controller.signal });
        await vi.waitFor(async () => expect((await ids()).length).toBeGreaterThan(before.length));
        controller.abort();
        expect((await scan).ok).toBe(false);
        expect(await ids()).toEqual(before);
        expect(
          (await client.Runtime.evaluate({ expression: "document.querySelector('main').id" }))
            .result.value,
        ).toBe("borrowed");
      } finally {
        await client.close();
      }
    } finally {
      browser.close();
      server.close();
    }
  },
  30000,
);

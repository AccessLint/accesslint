import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { windowsPage } from "./companion.mjs";

for (const broken of [true, false]) {
  test("Windows companion keyboard and AX, broken=" + broken, async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage({ offline: true });
      await page.setContent(windowsPage("invoice", broken));
      for (const [id, month] of [
        ["slot-a", "April"],
        ["slot-b", "May"],
      ]) {
        await page.keyboard.press("Tab");
        const name = broken ? "Preview" : "Preview " + month + " statement";
        assert.equal(await page.locator(":focus").getAttribute("id"), id);
        assert.equal(
          await page.getByRole("button", { name, exact: true }).and(page.locator(":focus")).count(),
          1,
        );
      }
      assert.equal((await page.evaluate(() => window.snapshot())).actions, 0);
      await page.setContent(windowsPage("alerts", broken));
      await page.keyboard.press("Tab");
      assert.equal(
        await page
          .getByRole("checkbox", { name: "Departure alerts", checked: false, exact: true })
          .count(),
        1,
      );
      await page.keyboard.press("Space");
      const name = broken ? "Departure alerts off" : "Departure alerts";
      assert.equal(
        await page.getByRole("checkbox", { name, checked: true, exact: true }).count(),
        1,
      );
      assert.deepEqual(await page.evaluate(() => window.snapshot()), {
        actions: 1,
        value: "on",
        labels: [name],
        visible: ["Departure alerts"],
      });
    } finally {
      await browser.close();
    }
  });
}

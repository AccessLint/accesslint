import { expect, test } from "@playwright/test";
import { observePage, type ObservationEvent } from "./observe";

const html = `<!doctype html><html lang="en"><title>Exports</title>
<main><h1>Reports</h1>
<button id="options" aria-expanded="false" aria-controls="settings">Options</button>
<section hidden id="settings"><input id="field"></section>
<p role="alert"></p>
</main>
<script>
  const button = document.querySelector("#options");
  const panel = document.querySelector("#settings");
  button.onclick = () => {
    panel.hidden = !panel.hidden;
    button.setAttribute("aria-expanded",String(!panel.hidden));
    document.querySelector("[role=alert]").textContent = panel.hidden ? "" : "Enter an email";
  };
</script></html>`;

test("publishes ordered previews and settled changes without changing the page's engine", async ({
  page,
}) => {
  await page.setContent(html);
  await page.evaluate(() => {
    Object.assign(window, {
      AccessLint: "page",
      AccessLintCore: "existing",
      AccessLintObserver: "private",
    });
  });
  const events: ObservationEvent[] = [];
  const session = await observePage(page, {
    onEvent(event) {
      events.push(event);
    },
  });
  expect(session.initial).toMatchObject({ id: 0, settled: true, baseline: true, comparedTo: null });
  const toggle = () => page.getByRole("button", { name: "Options" }).click();
  const opened = await session.act("open", toggle);
  expect(opened).toMatchObject({
    settled: true,
    comparedTo: 0,
    baseline: false,
    open: ["Options"],
    audit: {
      added: expect.arrayContaining([
        expect.objectContaining({ rule: "labels-and-names/form-label", targets: ["#field"] }),
      ]),
    },
  });
  if (!opened.settled) throw Error("Expected settled report");
  expect(opened.changes).toContainEqual({
    target: "#options",
    from: { expanded: "false" },
    to: { expanded: "true" },
  });
  expect(opened.changes).toContainEqual(
    expect.objectContaining({ to: { message: "Enter an email" } }),
  );
  expect(opened.snapshot).toBeUndefined();
  const closed = await session.act(2, toggle);
  expect(closed).toMatchObject({
    comparedTo: "open",
    open: [],
    audit: { cleared: [{ targets: ["#field"] }] },
  });
  expect(events.map(({ type, id }) => [type, id])).toEqual([
    ["report", 0],
    ["preview", "open"],
    ["report", "open"],
    ["preview", 2],
    ["report", 2],
  ]);
  expect(events[1]).toMatchObject({ pending: true, focus: { name: "Options", role: "button" } });
  expect(
    await page.evaluate(() => [
      Reflect.get(window, "AccessLint"),
      Reflect.get(window, "AccessLintCore"),
      Reflect.get(window, "AccessLintObserver"),
    ]),
  ).toEqual(["page", "existing", "private"]);
  await session.close();
  await session.close();
  await expect(session.act(3)).rejects.toThrow(/closed/);
});

test("an interrupted observation resets on navigation without repeating the action", async ({
  page,
}) => {
  await page.route("https://fixture.test/**", (route) =>
    route.fulfill({ contentType: "text/html", body: html }),
  );
  await page.goto("https://fixture.test/start");
  const session = await observePage(page, { quietMs: 60 });
  let calls = 0;
  const navigated = await session.act(1, async () => {
    calls++;
    await page.evaluate(() => {
      setTimeout(() => location.assign("/next?secret=test#private"), 20);
    });
  });
  expect(calls).toBe(1);
  expect(navigated).toMatchObject({
    path: "/next",
    settled: true,
    baseline: true,
    comparedTo: null,
  });
  const same = await session.act(2, () =>
    page.evaluate(() => history.pushState(null, "", "/other")),
  );
  expect(same).toMatchObject({ path: "/other", baseline: false, comparedTo: 1 });
  const reload = await session.act(3, () => page.reload());
  expect(reload).toMatchObject({ baseline: true, comparedTo: null });
  await session.close();
});

test("pending results preserve the last settled baseline and omit scan evidence", async ({
  page,
}) => {
  await page.setContent(html);
  const session = await observePage(page, { timeoutMs: 300, quietMs: 60, includeSnapshot: true });
  const pending = await session.act("busy", async () => {
    await page.locator("#options").click();
    await page.evaluate(() => {
      const timer = setInterval(() => document.body.toggleAttribute("data-moving"), 10);
      document.addEventListener("stop-animation", () => clearInterval(timer), { once: true });
    });
  });
  expect(pending).toMatchObject({ settled: false, audit: { pending: true }, ms: { scan: 0 } });
  expect(pending).not.toHaveProperty("snapshot");
  await page.evaluate(() => document.dispatchEvent(new Event("stop-animation")));
  const rechecked = await session.act("recheck");
  expect(rechecked).toMatchObject({
    settled: true,
    comparedTo: 0,
    audit: { added: [{ targets: ["#field"] }] },
  });
  await session.close();
});

test("rejects overlapping and invalid actions before they can change the page", async ({
  page,
}) => {
  await page.setContent(html);
  const session = await observePage(page);
  let calls = 0;
  const running = session.act(1, async () => {
    calls++;
  });
  await expect(session.act(2, () => calls++)).rejects.toThrow(/previous action/);
  await expect(session.close()).rejects.toThrow(/current action/);
  await running;
  await expect(session.act(NaN, () => calls++)).rejects.toThrow(/ID/);
  await expect(
    session.act(3, () => {
      calls++;
      throw Error("execution context was destroyed");
    }),
  ).rejects.toThrow(/destroyed/);
  expect(calls).toBe(2);
  expect(await session.act(4)).toMatchObject({ comparedTo: 1 });
  await page.close();
  await session.close();
});

test("a failed publisher drains a capture, releases its baseline and allows recovery", async ({
  page,
}) => {
  await page.setContent(html);
  const observer = await observePage(page, {
    onEvent: async (event) => {
      if (event.type === "preview" && event.id === 1) throw Error("unavailable");
    },
  });
  await expect(observer.act(1, () => page.keyboard.press("Tab"))).rejects.toThrow("unavailable");
  expect(await observer.act(2)).toMatchObject({ baseline: true, focus: { name: "Options" } });
  await observer.close();
});

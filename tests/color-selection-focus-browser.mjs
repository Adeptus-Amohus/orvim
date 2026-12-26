import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const dir =
    (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
    "/color-freeze-qa",
  b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  }),
  p = await b.newPage({ viewport: { width: 1280, height: 950 } });
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator("[data-page=projects]:visible").first().click();
  const card = p.locator(".project-board-card[data-kind=task]").first(),
    id = Number(await card.getAttribute("data-item-id"));
  await card.locator(".project-item-name").click();
  const before = await p.evaluate(() => window.testRuntime.snapshot());
  const results = [];
  for (const theme of ["light", "dark"]) {
    await p
      .locator("button[data-appearance=" + theme + "]")
      .evaluate((e) => e.click());
    for (const tone of [
      "sun",
      "pine",
      "winter",
      "scarlet",
      "neutral",
      "pine",
    ]) {
      const button = p.locator("#task-form [data-tone-value=" + tone + "]");
      await button.click();
      const v = await button.evaluate((e) => {
        const s = getComputedStyle(e, "::after");
        return {
          focused: document.activeElement === e,
          pressed: e.getAttribute("aria-pressed"),
          content: s.content,
          border: s.borderStyle,
          width: parseFloat(s.borderWidth),
          color: s.borderColor,
        };
      });
      assert.ok(v.focused);
      assert.equal(v.pressed, "true");
      assert.notEqual(v.content, "none");
      assert.equal(v.border, "solid");
      assert.ok(v.width >= 1.5);
      assert.equal(
        await p.locator("#task-form .tone-options [aria-pressed=true]").count(),
        1,
      );
      results.push({ theme, tone, ...v });
    }
    await p.locator("#task-form .tone-field").screenshot({
      path: dir + "/browser-selected-focused-" + theme + ".png",
    });
  }
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks,
    before.data.tasks,
  );
  await p.keyboard.press("Tab");
  assert.notEqual(
    await p
      .locator("#task-form [aria-pressed=true]")
      .evaluate((e) => getComputedStyle(e, "::after").content),
    "none",
  );
  await p.locator("#task-form button[type=submit]").click();
  const after = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(after.data.tasks.find((x) => x.id === id).tone, "pine");
  fs.writeFileSync(
    dir + "/browser-focus-result.json",
    JSON.stringify(results, null, 2),
  );
  console.log(
    "PASS real pointer focus retains selected ring in both themes; blur/tab retains selection; saved tone correct",
  );
} finally {
  await b.close();
}

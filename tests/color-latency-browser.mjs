import assert from "node:assert/strict";
import { chromium } from "playwright";
import fs from "node:fs";
const b = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const p = await b.newPage();
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      base = d.data.tasks[0];
    for (let i = 0; i < 5000; i++)
      d.data.tasks.push({
        ...base,
        id: 50000 + i,
        context: "Other",
        title: "Load " + i,
      });
    window.testRuntime.applyRemote(d);
  });
  await p.locator("[data-page=projects]:visible").first().click();
  await p.locator(".project-item-name:visible").first().click();
  const results = await p.evaluate(async () => {
    const original = window.testServices.persist;
    let calls = 0;
    window.testServices.persist = (d) => {
      calls++;
      original(d);
    };
    const results = [];
    for (const b of document.querySelectorAll(
      "#task-form .tone-options button",
    )) {
      calls = 0;
      const start = performance.now();
      b.click();
      await new Promise((r) =>
        requestAnimationFrame(() => requestAnimationFrame(r)),
      );
      results.push({ ms: performance.now() - start, calls });
    }
    window.testServices.persist = original;
    return results;
  });
  for (const result of results)
    assert.equal(
      result.calls,
      0,
      "Color selection must not persist the workspace",
    );
  console.log(results);
  fs.writeFileSync(
    (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
      "/task-interaction-qa/color-after.json",
    JSON.stringify(results, null, 2),
  );
} finally {
  await b.close();
}

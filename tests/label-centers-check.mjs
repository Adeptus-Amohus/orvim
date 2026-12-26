import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
  executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator("[data-page=projects]:visible").first().click();
  await p.locator("[data-project-view=list]").click();
  for (const font of ["system", "soft", "libron"]) {
    await p.locator("#font-select").evaluate((e, v) => {
      e.value = v;
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }, font);
    await p.evaluate(() => document.fonts.ready);
    console.log(
      font,
      await p
        .locator(".project-board-card")
        .first()
        .evaluate((e) => {
          const values = [
            ".project-item-name",
            ".project-status-control .control-caption",
            ".project-priority-control .control-caption",
          ].map((s) => {
            const r = new Range();
            r.selectNodeContents(e.querySelector(s));
            const a = r.getClientRects()[0];
            return a.y + a.height / 2;
          });
          return values;
        }),
    );
  }
} finally {
  await b.close();
}

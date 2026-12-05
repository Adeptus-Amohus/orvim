import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out =
  process.env.PROJECT_QA_DIR || ".artifacts/project-production-colors";
fs.mkdirSync(out, { recursive: true });
const css = fs
  .readdirSync("dist/assets")
  .filter((f) => f.endsWith(".css"))
  .map((f) => fs.readFileSync(`dist/assets/${f}`, "utf8"))
  .join("\n");
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  for (const os of ["light", "dark"])
    for (const app of ["light", "dark"]) {
      const page = await browser.newPage({
        colorScheme: os,
        viewport: { width: 1000, height: 600 },
      });
      await page.setContent(
        `<style>${css}</style><div id="life-os-workspace" data-rendered-appearance="${app}" style="color-scheme:${app}"><section id="projects-screen"><div class="project-board"><section class="project-column" data-stage="planned"><h4 class="project-column-head"><span class="project-status-badge">План</span></h4><article class="project-board-card"><div class="project-card-title">Собрать референсы</div><button class="project-property-tag" data-value="planned">План</button></article></section><section class="project-column" data-stage="active"><h4>В работе</h4></section><section class="project-column" data-stage="done"><h4>Готово</h4></section></div></section></div>`,
      );
      const colors = await page.evaluate(() => ({
        tag: getComputedStyle(document.querySelector(".project-property-tag"))
          .backgroundColor,
        stage: getComputedStyle(document.querySelector(".project-column"))
          .getPropertyValue("--stage-bg")
          .trim(),
      }));
      assert.equal(
        colors.tag,
        app === "light" ? "rgb(249, 237, 198)" : "rgb(73, 62, 35)",
      );
      assert.equal(colors.stage, app === "light" ? "#fbf4db" : "#393322");
      await page.screenshot({
        path: `${out}/production-os-${os}-app-${app}.png`,
      });
      await page.close();
    }
  const p = await browser.newPage();
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator('[data-page="projects"]:visible').first().click();
  assert.equal(await p.locator("#project-add").isVisible(), false);
  await p.locator("#project-list-toggle").click();
  assert.equal(await p.locator("#project-add").isVisible(), true);
  assert.ok(await p.locator(".project-option:visible").count());
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("#project-menu").isVisible(), false);
  await p.locator("#project-list-toggle").click();
  await p.locator("#project-add").click();
  assert.ok(await p.locator("#project-dialog").isVisible());
  assert.equal(await p.locator("#project-menu").isVisible(), false);
  await p.locator("#project-dialog [data-close]").first().click();
  assert.ok(
    await p
      .locator("#project-list-toggle")
      .evaluate((e) => e === document.activeElement),
  );
  fs.writeFileSync(
    `${out}/production-colors-check.json`,
    JSON.stringify(
      {
        passed: true,
        scope:
          "Actual built CSS, OS light/dark x Orvim light/dark; icon menu, create entry point and Escape/focus",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

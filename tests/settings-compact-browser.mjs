import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/settings-compact";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator('[data-page="projects"]:visible').first().click();
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 950 });
    const name = await p.locator("#project-name").boundingBox(),
      arrow = await p.locator("#project-list-toggle").boundingBox();
    assert.ok(
      arrow.x >= name.x + name.width - 1,
      "Project arrow is to the right of title",
    );
    await p.locator("#project-list-toggle").click();
    assert.ok(await p.locator("#project-add").isVisible());
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    await p.keyboard.press("Escape");
    await p.screenshot({ path: `${out}/project-${width}.png` });
  }
  await p.setViewportSize({ width: 1280, height: 950 });
  await p.locator('[data-open="settings-dialog"]:visible').first().click();
  await p.locator("#settings-tab-data").click();
  assert.equal(
    await p.locator("#settings-panel-data > .settings-disclosure").count(),
    4,
  );
  assert.deepEqual(
    await p
      .locator("#settings-panel-data > .settings-disclosure > summary strong")
      .allTextContents(),
    ["Резервная копия", "Синхронизация", "Приложение", "Удаление данных"],
  );
  assert.equal(
    await p
      .locator(
        "#settings-panel-data > .settings-disclosure > .settings-data-card",
      )
      .count(),
    5,
  );
  const state = await p.evaluate(() => window.testRuntime.snapshot());
  await p.screenshot({ path: out + "/settings-collapsed.png" });
  await p
    .locator("#settings-panel-data > .settings-disclosure > summary")
    .first()
    .click();
  for (const id of [
    "backup-download",
    "backup-file",
    "export-csv",
    "file-transfer-export",
    "file-transfer-import",
    "lan-settings",
    "save-protected-backup",
    "restore-protected-backup",
    "delete-all-data",
  ])
    assert.equal(await p.locator("#" + id).count(), 1, id + " retained once");
  assert.equal(await p.locator("#file-transfer-export").isVisible(), false);
  await p
    .locator("#settings-panel-data > .settings-disclosure > summary")
    .nth(1)
    .click();
  assert.ok(await p.locator("#lan-settings").isVisible());
  await p.screenshot({ path: out + "/settings-transfer.png" });
  for (const width of [1280, 390])
    for (const theme of ["light", "dark"]) {
      await p.locator(`#settings-tab-appearance`).click();
      await p.locator(`button[data-appearance="${theme}"]`).click();
      await p.locator("#settings-tab-data").click();
      await p.setViewportSize({ width, height: 950 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await p.screenshot({ path: `${out}/settings-${width}-${theme}.png` });
    }
  const after = await p.evaluate(() => window.testRuntime.snapshot());
  assert.deepEqual(after.data.tasks, state.data.tasks);
  assert.deepEqual(after.data.events, state.data.events);
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium synthetic data: arrow right at two widths; Separated backup/sync/application/deletion groups; one restore entry; legacy controls hidden; network visible; light/dark desktop/mobile; records unchanged. Native services mocked.",
      },
      null,
      2,
    ),
  );
} finally {
  await b.close();
}

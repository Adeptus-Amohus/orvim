import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const out = process.env.PROJECT_QA_DIR || ".artifacts/project-refinement";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
try {
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.locator('[data-page="projects"]:visible').first().click();
  assert.equal(await page.locator("#project-section-tabs button").count(), 3);
  await page.locator('[data-project-view="list"]').click();
  assert.deepEqual(
    (await page.locator(".project-table-head > span").allTextContents()).map(
      (t) => t.replace(/[↑↓↕]/g, "").trim(),
    ),
    ["Задача", "Этап", "Дата / время", "Приоритет"],
  );
  const title = await page.locator(".project-item-name").first().innerText();
  await page
    .locator('.project-property-tag[data-property="status"]')
    .first()
    .click();
  await page
    .locator(".rounded-option")
    .filter({ hasText: "В работе", exact: true })
    .click();
  // The list is redrawn a moment after the choice, so wait for the result.
  await page
    .locator('.project-property-tag[data-value="active"]')
    .waitFor({ state: "visible" });
  const row = page.locator(".project-board-card").filter({
    has: page
      .locator(".project-item-name")
      .filter({ hasText: title, exact: true }),
  });
  await row.locator('[data-property="priority"]').click();
  await page
    .locator(".rounded-option")
    .filter({ hasText: "Высокий", exact: true })
    .click();
  await row.locator(".task-check").click();
  await row.and(page.locator('[data-done="true"]')).waitFor();
  await row.locator(".task-check").click();
  await row.and(page.locator('[data-done="false"]')).waitFor();
  await page.reload();
  await page.locator(".project-table").waitFor();
  const saved = await page.evaluate(() => window.testRuntime.snapshot());
  assert.ok(
    [...saved.data.tasks, ...saved.data.events].some(
      (t) =>
        t.title === title &&
        t.priority === "high" &&
        t.status === "active" &&
        !t.done,
    ),
  );
  await page
    .locator("#project-section-tabs button")
    .filter({ hasText: "Файлы", exact: true })
    .click();
  await page.locator(".project-material-empty").waitFor();
  await page.locator(".project-material-add").click();
  await page.locator("#archive-item-review").waitFor();
  await page.locator("#archive-item-dialog [data-close]").first().click();
  await page
    .locator("#project-section-tabs button")
    .filter({ hasText: "Задачи", exact: true })
    .click();
  await page.evaluate(() => {
    const d = window.testRuntime.snapshot();
    d.data.tasks = Array.from({ length: 1000 }, (_, i) => ({
      ...d.data.tasks[0],
      id: 80000 + i,
      // workflowStatus takes precedence over the legacy status field.
      workflowStatus: "planned",
      status: "planned",
      done: false,
      title:
        i === 0
          ? "Длинная задача / Long task " + "описание ".repeat(35)
          : "Task / Задача " + i,
      priority: ["high", "medium", "low", "none"][i % 4],
    }));
    window.testRuntime.applyRemote(d);
  });
  for (const width of [1440, 900, 390])
    for (const theme of ["light", "dark"]) {
      await page.setViewportSize({ width, height: 950 });
      await page
        .locator(`button[data-appearance="${theme}"]`)
        .evaluate((e) => e.click());
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      );
      assert.equal(overflow, false, `page overflow ${width}/${theme}`);
      await page.screenshot({ path: `${out}/table-${width}-${theme}.png` });
    }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.locator('[data-project-view="board"]').click();
  // A real pointer drag between stages, on synthetic records. With a mouse the
  // card itself is dragged: there is no separate handle.
  const handle = page
    .locator('.project-column[data-stage="planned"] .project-card-title')
    .first();
  const target = page.locator('.project-column[data-stage="active"]');
  const a = await handle.boundingBox(),
    b = await target.boundingBox();
  const draggedId = Number(
    await handle.locator("..").getAttribute("data-item-id"),
  );
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + 65, { steps: 15 });
  await page.mouse.up();
  assert.equal(
    await page.evaluate(
      (id) =>
        window.testRuntime.snapshot().data.tasks.find((t) => t.id === id)
          .status,
      draggedId,
    ),
    "active",
  );
  await page.evaluate(() => {
    const d = window.testRuntime.snapshot();
    d.data.tasks = [];
    d.data.events = [];
    window.testRuntime.applyRemote(d);
  });
  await page.screenshot({ path: `${out}/empty-project.png` });
  assert.equal(await page.locator("#project-section-tabs button").count(), 3);
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    `${out}/refinement-check.json`,
    JSON.stringify(
      {
        passed: true,
        errors,
        scope:
          "Chromium, synthetic data, native services mocked; picker clicks, toggle twice, reload, 1000 records, 3 widths, 2 themes, empty project; pointer drag exercised",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

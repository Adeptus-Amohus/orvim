import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/interface-polish";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot();
    const t = d.data.tasks[0];
    d.data.events = [];
    d.data.tasks = [
      {
        ...t,
        id: 8101,
        title: "Первая",
        status: "planned",
        workflowStatus: "planned",
        done: false,
        priority: "low",
        date: "2026-12-10",
        order: 0,
      },
      {
        ...t,
        id: 8102,
        title: "Вторая",
        status: "active",
        workflowStatus: "active",
        done: false,
        priority: "high",
        date: "2026-12-01",
        order: 1,
      },
      {
        ...t,
        id: 8103,
        title: "Готовая",
        status: "done",
        workflowStatus: "done",
        done: true,
        priority: "medium",
        order: 0,
      },
    ];
    window.testRuntime.applyRemote(d);
  });
  assert.deepEqual(
    await p.locator("#project-section-tabs button").allTextContents(),
    ["Задачи", "Ссылки", "Файлы"],
  );
  await p.locator('[data-project-view="list"]').click();
  assert.equal(await p.locator(".project-table .project-column").count(), 2);
  assert.equal(
    await p
      .locator('.project-table [data-stage="pending"] .project-board-card')
      .count(),
    2,
  );
  const rows = () =>
    p.locator('.project-table [data-stage="pending"] .project-item-name');
  await p
    .locator(".project-sort-button")
    .filter({ hasText: "Приоритет" })
    .click();
  assert.deepEqual(await rows().allTextContents(), ["Вторая", "Первая"]);
  await p.locator(".project-sort-button").filter({ hasText: "Дата" }).click();
  assert.deepEqual(await rows().allTextContents(), ["Вторая", "Первая"]);
  await p.locator(".project-sort-button").filter({ hasText: "Этап" }).click();
  assert.deepEqual(await rows().allTextContents(), ["Первая", "Вторая"]);
  await p.locator(".project-sort-button").filter({ hasText: "Этап" }).click();
  assert.deepEqual(await rows().allTextContents(), ["Вторая", "Первая"]);
  const a = await rows().first().boundingBox(),
    z = await rows().last().boundingBox();
  await p.mouse.move(a.x + 70, a.y + 12);
  await p.mouse.down();
  await p.mouse.move(z.x + 80, z.y + z.height + 10, { steps: 12 });
  assert.equal(
    await p
      .locator(
        ".project-drag-ghost select,.project-drag-ghost button,.project-drag-ghost .control-trigger",
      )
      .count(),
    0,
  );
  assert.ok((await p.locator(".project-drop-slot").boundingBox()).height <= 3);
  assert.equal(
    await p
      .locator('.project-column[data-drop="true"]')
      .evaluate((e) => getComputedStyle(e).boxShadow),
    "none",
  );
  await p.screenshot({ path: out + "/drag-preview.png" });
  await p.mouse.up();
  assert.equal(await p.locator(".project-drag-ghost").count(), 0);
  assert.equal(await p.locator("#task-dialog").isVisible(), false);
  assert.deepEqual(await rows().allTextContents(), ["Первая", "Вторая"]);
  await p.reload();
  await p.locator(".project-table").waitFor();
  assert.deepEqual(await rows().allTextContents(), ["Первая", "Вторая"]);
  assert.equal(await p.locator("#project-actions-open").isVisible(), false);
  assert.equal(await p.locator("#project-remove").isVisible(), false);
  await p.locator("#project-name").click();
  assert.ok(await p.locator("#project-dialog").isVisible());
  await p.locator("#project-dialog [data-close]").first().click();
  assert.ok(
    await p
      .locator("#project-name")
      .evaluate(
        (e) =>
          getComputedStyle(e).width !== getComputedStyle(e.parentElement).width,
      ),
  );
  await p.screenshot({ path: out + "/table.png" });
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot();
    d.data.archiveItems = [
      {
        id: 9201,
        name: "Книга для проекта",
        category: "Книги",
        kind: "book",
        date: "2026-12-05",
        rating: null,
        review: "Тестовое описание",
      },
    ];
    d.data.archiveCategories = ["Книги", "Фильмы"];
    window.testRuntime.applyRemote(d);
  });
  for (const width of [1440, 390])
    for (const theme of ["light", "dark"]) {
      await p.setViewportSize({ width, height: 950 });
      await p
        .locator(`button[data-appearance="${theme}"]`)
        .evaluate((e) => e.click());
      for (const page of ["thoughts", "life", "archive"]) {
        await p.locator(`[data-page="${page}"]:visible`).first().click();
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        await p.screenshot({ path: `${out}/${page}-${width}-${theme}.png` });
      }
    }
  await p.locator('[data-page="life"]:visible').first().click();
  await p.locator('[data-life-tab="finances"]:visible').first().click();
  await p.locator(".finance-transaction-search").fill("Проверка");
  const input = await p
    .locator(".finance-transaction-search")
    .evaluate((e) => ({
      outline: getComputedStyle(e).outlineStyle,
      height: e.getBoundingClientRect().height,
    }));
  assert.equal(input.outline, "none");
  assert.ok(input.height >= 44);
  await p.screenshot({ path: out + "/finance-search.png" });
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/polish-check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium synthetic data: title drag + clean ghost + 6px slot + reload order; 3 sort fields + direction; header actions; 3 tabs; 3 pages x 2 widths x 2 themes; finance search focus; native services mocked",
      },
      null,
      2,
    ),
  );
} finally {
  await b.close();
}

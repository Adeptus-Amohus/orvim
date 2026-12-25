import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const root = process.env.PROJECT_QA_DIR || ".artifacts/project-interface";
fs.mkdirSync(root, { recursive: true });
const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  }),
  errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator("#project-task-add").waitFor({ state: "attached" });
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.locator("#project-task-add").click();
  await p.locator("#capture-text").fill("Цветная задача — первый ввод");
  assert.ok(await p.locator("#capture-form .tone-field").isVisible());
  await p.locator('#capture-form [data-tone-value="scarlet"]').click();
  await p.locator("#capture-form button[type=submit]").click();
  await p.waitForTimeout(400);
  let doc = await p.evaluate(() => window.testRuntime.snapshot());
  let item = doc.data.tasks.find(
    (t) => t.title === "Цветная задача — первый ввод",
  );
  assert.equal(item.tone, "scarlet");
  await p.locator(".project-item-name").filter({ hasText: item.title }).click();
  assert.equal(
    await p.locator("#task-form .tone-field").getAttribute("data-value"),
    "scarlet",
  );
  await p.locator("#task-date").fill("2026-12-08");
  await p.locator("#task-time").fill("10:00");
  await p.locator("#task-form button[type=submit]").click();
  await p.waitForTimeout(400);
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  item = doc.data.events.find((t) => t.title === item.title);
  assert.equal(item.tone, "scarlet");
  await p.locator(".project-item-name").filter({ hasText: item.title }).click();
  assert.ok(await p.locator("#event-form .tone-field").isVisible());
  await p.locator('#event-form [data-event-tone="winter"]').click();
  await p.locator("#event-form button[type=submit]").click();
  await p.locator('[data-project-view="list"]').click();
  await p.waitForTimeout(500);
  assert.ok(await p.locator(".project-table-head").isVisible());
  await p
    .locator(".project-table .project-priority-select")
    .first()
    .selectOption("high");
  await p.waitForTimeout(500);
  await p.screenshot({ path: root + "/desktop-table.png", fullPage: true });
  await p.reload();
  await p.locator(".project-table").waitFor();
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    doc.data.events.find((t) => t.title === item.title).tone,
    "winter",
  );
  assert.ok(
    [...doc.data.tasks, ...doc.data.events].some((t) => t.priority === "high"),
  );
  await p.locator('[data-project-view="board"]').click();
  await p.screenshot({ path: root + "/desktop-board.png", fullPage: true });
  await p.locator("#project-task-add").click();
  await p.locator("#capture-form summary").click();
  await p
    .locator("#capture-description")
    .fill(
      "Описание на русском и English\n- Первый пункт\n- Second item\n- Третий пункт",
    );
  assert.ok(
    await p
      .locator("#capture-description")
      .evaluate((e) => e.getBoundingClientRect().height >= 200),
  );
  await p.screenshot({
    path: root + "/desktop-description.png",
    fullPage: true,
  });
  const description = await p.locator("#capture-description").inputValue();
  await p.locator("#capture-text").fill("Описание QA");
  await p.locator("#capture-form button[type=submit]").click();
  await p
    .locator(".project-item-name")
    .filter({ hasText: "Описание QA", exact: true })
    .click();
  assert.equal(await p.locator("#task-description").inputValue(), description);
  await p.locator("#task-dialog [data-close]").first().click();
  for (const scale of [1, 1.25, 1.5])
    for (const theme of ["light", "dark"]) {
      const context = await browser.newContext({
        viewport: { width: 1280, height: 950 },
        deviceScaleFactor: scale,
      });
      const page = await context.newPage();
      await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
      await page.locator("#project-task-add").waitFor({ state: "attached" });
      await page
        .locator(`button[data-appearance="${theme}"]`)
        .evaluate((e) => e.click());
      await page.locator('[data-page="projects"]:visible').first().click();
      await page.locator("#project-task-add").click();
      await page.screenshot({ path: `${root}/palette-${theme}-${scale}.png` });
      await context.close();
    }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("#project-task-add").click();
  assert.ok(await p.locator("#capture-form .tone-field").isVisible());
  await p.locator("#capture-form summary").click();
  assert.ok(
    await p
      .locator("#capture-description")
      .evaluate((e) => e.getBoundingClientRect().height === 160),
  );
  await p.screenshot({
    path: root + "/mobile-description.png",
    fullPage: true,
  });
  await p.locator("#capture-dialog [data-close]").first().click();
  await p.setViewportSize({ width: 1440, height: 1100 });
  await p.locator("#project-task-add").click();
  await p.locator("#capture-text").fill("Повтор цвета");
  await p.locator("#capture-date").fill("2026-12-08");
  await p.locator('#capture-form [data-tone-value="pine"]').click();
  await p.locator("#capture-form summary").click();
  await p.locator("#capture-repeat").selectOption("daily");
  await p.locator("#capture-repeat-until").fill("2026-12-10");
  await p.locator("#capture-form button[type=submit]").click();
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    doc.data.tasks.filter(
      (t) => t.title === "Повтор цвета" && t.tone === "pine",
    ).length,
    3,
  );
  // Synthetic linked material types, without generating new collections or copies.
  await p.evaluate(() => {
    const doc = window.testRuntime.snapshot();
    const project = doc.data.projects.find((t) => t.name === "Проверка");
    project.materialIds = [9001, 9002];
    doc.data.archiveItems.push(
      {
        id: 9001,
        name: "Ссылка QA",
        category: "@project-materials",
        kind: "material",
        date: "2026-12-05",
        rating: null,
        review: "",
        url: "https://example.com/qa",
        originProjectId: project.id,
      },
      {
        id: 9002,
        name: "Документ QA",
        category: "@project-materials",
        kind: "material",
        date: "2026-12-05",
        rating: null,
        review: "Заметки проекта",
        originProjectId: project.id,
      },
    );
    window.testRuntime.applyRemote(doc);
  });
  await p
    .locator("#project-section-tabs button")
    .filter({ hasText: "Ссылки", exact: true })
    .click();
  assert.equal(
    await p.locator("#project-materials .db-material-row:visible").count(),
    1,
  );
  assert.ok(
    (
      await p.locator("#project-materials .db-material-row:visible").innerText()
    ).includes("Ссылка QA"),
  );
  await p
    .locator("#project-section-tabs button")
    .filter({ hasText: "Файлы", exact: true })
    .click();
  assert.equal(
    await p.locator("#project-materials .db-material-row:visible").count(),
    1,
  );
  assert.ok(
    (
      await p.locator("#project-materials .db-material-row:visible").innerText()
    ).includes("Документ QA"),
  );
  await p.screenshot({ path: root + "/desktop-tabs.png", fullPage: true });
  await p.locator('[aria-label="Поиск"]:visible').first().click();
  await p
    .locator("#search-dialog input[type=search]")
    .first()
    .fill("Документ QA");
  await p.locator(".search-result").first().waitFor();
  assert.match(
    await p.locator(".search-result small").first().textContent(),
    /· Материалы проектов$/,
    "a found material names its collection in words",
  );
  await p.locator("#search-dialog .close").click();
  await p
    .locator("#project-section-tabs button")
    .filter({ hasText: "Файлы", exact: true })
    .click();
  assert.equal(
    await p.locator("#project-materials .db-material-row:visible").count(),
    1,
  );
  await p.evaluate(() => {
    window.testServices.saveFile = async (name, type, content) => {
      window.projectExport = content;
      return true;
    };
    document.querySelector("#backup-download").click();
  });
  await p.waitForFunction(() => window.projectExport);
  const exported = await p.evaluate(() => JSON.parse(window.projectExport));
  assert.equal(
    exported.data.events.find((t) => t.title === item.title).tone,
    "winter",
  );
  assert.ok(
    [...exported.data.tasks, ...exported.data.events].some(
      (t) => t.priority === "high",
    ),
  );
  await p.locator("#backup-file").setInputFiles({
    name: "projects-roundtrip.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await p.waitForFunction(
    () => !document.querySelector("#backup-preview").hidden,
  );
  await p.locator("#backup-preview .button-primary").evaluate((e) => e.click());
  await p.waitForTimeout(300);
  const restored = await p.evaluate(() => window.testRuntime.snapshot());
  assert.deepEqual(restored.data.tasks, exported.data.tasks);
  assert.deepEqual(restored.data.events, exported.data.events);
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    root + "/check.json",
    JSON.stringify(
      {
        passed: true,
        errors,
        scope:
          "Chromium test harness; mocked native services. Actual Windows/Android and OS DPI not verified.",
      },
      null,
      2,
    ),
  );
  console.log(
    "Palette, conversion, persistence, repeats, table/priority, material tabs, responsive description and 6 palette renders PASS",
  );
} finally {
  await browser.close();
}

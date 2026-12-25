import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/design-return";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const p = await b.newPage({ viewport: { width: 1280, height: 950 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator('[data-page="projects"]:visible').first().click();
  // Real pointer selection beginning in a form and ending on its backdrop.
  async function selectOutside(overlay, field, asks = true) {
    const original = await field.inputValue();
    const box = await field.boundingBox();
    await p.mouse.move(box.x + 35, box.y + 18);
    await p.mouse.down();
    await p.mouse.move(8, Math.max(10, box.y + 18), { steps: 12 });
    await p.mouse.up();
    assert.equal(await field.inputValue(), original);
    assert.ok(
      await field.evaluate((e) => e.selectionEnd > e.selectionStart),
      "Real text range selected",
    );
    assert.ok(await overlay.isVisible(), "Selection must keep the dialog open");
    await overlay.click({ position: { x: 4, y: 4 } });
    // The text was changed, so an ordinary backdrop click asks before closing.
    // The material editor keeps a draft and needs no question.
    if (asks) await p.getByRole("button", { name: "Не сохранять" }).click();
    assert.equal(
      await overlay.isVisible(),
      false,
      "An ordinary backdrop click still closes",
    );
  }
  await p.locator("#project-task-add").click();
  await p
    .locator("#capture-text")
    .fill("Выделение текста задачи и отпускание снаружи");
  await selectOutside(p.locator("#capture-dialog"), p.locator("#capture-text"));
  await p.locator("#project-name").click();
  await p
    .locator("#project-new-description")
    .fill("Project description selection");
  await selectOutside(
    p.locator("#project-dialog"),
    p.locator("#project-new-description"),
  );
  await p
    .locator("#project-section-tabs button")
    .filter({ hasText: "Файлы", exact: true })
    .click();
  await p.locator(".project-material-add").click();
  await p.locator("#archive-item-name").fill("Материал — тест выделения");
  await selectOutside(
    p.locator("#archive-item-dialog"),
    p.locator("#archive-item-name"),
    false,
  );
  await p
    .locator("#project-section-tabs button")
    .filter({ hasText: "Задачи", exact: true })
    .click();
  await p.locator('[data-project-view="list"]').click();
  await p
    .locator(".project-table .project-priority-select")
    .first()
    .selectOption("high");
  await p.locator(".project-table .task-check").first().click();
  assert.equal(
    await p
      .locator('.project-table [data-done="true"] .project-priority-control')
      .first()
      .isVisible(),
    false,
  );
  const saved = await p.evaluate(() => window.testRuntime.snapshot());
  const completed = [...saved.data.tasks, ...saved.data.events].find(
    (t) => t.done,
  );
  assert.ok(completed);
  assert.equal(
    completed.priority,
    "high",
    "Completion preserves the stored priority",
  );
  await p.screenshot({ path: out + "/projects.png" });
  await p.locator('[data-page="life"]:visible').first().click();
  await p.screenshot({ path: out + "/life-restored.png" });
  await p.locator('[data-page="thoughts"]:visible').first().click();
  await p.screenshot({ path: out + "/thoughts-restored.png" });
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/selection-check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Real Chromium pointer selection from task/project/material inputs to backdrop, ordinary outside clicks still close; completed priority hidden; native services mocked",
      },
      null,
      2,
    ),
  );
} finally {
  await b.close();
}

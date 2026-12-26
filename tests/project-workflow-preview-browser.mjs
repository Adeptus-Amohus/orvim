import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const out =
  (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
  "/project-workflow-preview";
const b = await chromium.launch({
  executablePath:
    process.env.CHROME_PATH ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const save = async () => {
  if (await p.locator("#project-workflow-dialog").isVisible())
    await p
      .locator("#project-workflow-dialog")
      .getByRole("button", {
        name: /^(Сохранить|Применить перенос и сохранить)$/,
      })
      .click();
};
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator("[data-page=projects]:visible").first().click();
  await p.locator("#project-workflow-open").click();
  assert.equal(await p.locator(".workflow-row select").count(), 0);
  const groups = p.locator(".workflow-group"),
    stages = groups.nth(0),
    priorities = groups.nth(1);
  assert.equal(await stages.locator("input[type=checkbox]:checked").count(), 1);
  assert.equal(
    await stages.locator("input[type=checkbox]:disabled").count(),
    2,
  );
  await stages.getByRole("button", { name: "+ Добавить", exact: true }).click();
  await stages
    .locator(".workflow-row")
    .last()
    .locator("input")
    .first()
    .fill("Проверка");
  await save();
  if (await p.locator(".workflow-mapping").count()) await save();
  const doc = await p.evaluate(() => window.testRuntime.snapshot());
  const project = doc.data.projects.find(
    (x) => x.id === doc.data.selectedProjectId,
  );
  assert.equal(project.workflow.statuses.length, 4);
  const task = doc.data.tasks.find(
    (x) => x.context === project.name && !x.done,
  );
  assert.ok(task);
  const row = () => p.locator(`.project-board-card[data-item-id="${task.id}"]`);
  await row()
    .locator(".project-stage-select")
    .selectOption(project.workflow.statuses.at(-1).id, { force: true });
  await row()
    .locator(".task-check")
    .evaluate((e) => e.click());
  assert.equal(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks.find(
      (x) => x.id === task.id,
    ).done,
    true,
  );
  await row()
    .locator(".task-check")
    .evaluate((e) => e.click());
  let d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    d.data.tasks.find((x) => x.id === task.id).workflowStatus,
    project.workflow.statuses.at(-1).id,
  );
  await row()
    .locator(".project-priority-select")
    .selectOption("high", { force: true });
  assert.equal(
    await row()
      .locator(".project-priority-control .control-caption")
      .textContent(),
    "1",
  );
  await p.screenshot({ path: out + "/browser-board.png" });
  await p.locator("#project-workflow-open").click();
  await priorities
    .locator(".workflow-row")
    .nth(1)
    .getByRole("button", { name: "Ниже", exact: true })
    .click();
  await save();
  await save();
  assert.equal(
    await row()
      .locator(".project-priority-control .control-caption")
      .textContent(),
    "2",
  );
  await p.reload();
  await p.waitForSelector("#project-workflow-open", { state: "attached" });
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    d.data.tasks.find((x) => x.id === task.id).workflowStatus,
    project.workflow.statuses.at(-1).id,
  );
  for (const width of [360, 432, 1280]) {
    await p.setViewportSize({ width, height: 900 });
    await p.locator("[data-page=projects]:visible").first().click();
    await p.locator("[data-project-view=list]").click();
    await p.screenshot({ path: out + `/browser-table-${width}.png` });
    await p.locator("#project-workflow-open").click();
    await p.screenshot({ path: out + `/browser-settings-${width}.png` });
    const overflow = await p
      .locator("#project-workflow-dialog .dialog")
      .evaluate((e) => e.scrollWidth > e.clientWidth + 2);
    assert.equal(overflow, false);
    await p.locator("#project-workflow-dialog .close").click();
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS workflow editor, single final, round-trip completion, numeric priorities/reorder, reload, mobile settings",
  );
} finally {
  await b.close();
}

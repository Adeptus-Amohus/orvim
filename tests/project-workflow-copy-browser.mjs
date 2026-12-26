import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  }),
  p = await b.newPage();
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
  const s = p.locator(".workflow-group").first();
  await s.locator("input[type=checkbox]:checked").evaluate((e) => e.click());
  await s
    .locator(".workflow-row")
    .first()
    .locator("input[type=checkbox]")
    .evaluate((e) => e.click());
  assert.equal(await s.locator("input[type=checkbox]:checked").count(), 1);
  await save();
  if (await p.locator(".workflow-mapping").count()) await save();
  let before = await p.evaluate(() => window.testRuntime.snapshot());
  const target = before.data.projects.find(
    (x) => x.id === before.data.selectedProjectId,
  );
  assert.equal(target.workflow.statuses[0].phase, "done");
  await p.locator("#project-workflow-open").click();
  const source = p.locator(".workflow-copy select"),
    id = await source.locator("option").nth(1).getAttribute("value");
  await source.selectOption(id, { force: true });
  assert.ok(await p.locator(".workflow-mapping").count());
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.projects,
    before.data.projects,
  );
  await p.screenshot({
    path:
      (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
      "/project-workflow-preview/browser-copy-mapping.png",
  });
  await save();
  const after = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(after.data.tasks.length, before.data.tasks.length);
  assert.deepEqual(
    after.data.tasks.map((x) => x.done),
    before.data.tasks.map((x) => x.done),
  );
  assert.deepEqual(
    after.data.projects.find((x) => String(x.id) === id),
    before.data.projects.find((x) => String(x.id) === id),
  );
  await p.locator("#project-workflow-open").click();
  await p
    .locator(".workflow-group")
    .first()
    .locator(".workflow-row input")
    .first()
    .fill("Независимая копия");
  await save();
  await save();
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.projects.find(
      (x) => String(x.id) === id,
    ),
    before.data.projects.find((x) => String(x.id) === id),
  );
  console.log(
    "PASS change completion stage; copy preview non-mutating; task states preserved; independent copy",
  );
} finally {
  await b.close();
}

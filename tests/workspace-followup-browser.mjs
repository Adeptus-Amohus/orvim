import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/workspace-followup";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const p = await b.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.locator("#project-workflow-open").waitFor({ state: "attached" });
  assert.equal(await p.locator("#templates-open").isVisible(), false);
  assert.equal(await p.locator("#all-tasks-open").isVisible(), false);
  assert.ok((await p.locator("#timeline-window").boundingBox()).height >= 430);
  const before = await p.evaluate(() => window.testRuntime.snapshot());
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot();
    d.data.archiveCategories = ["Книги", "Фильмы"];
    d.data.archiveItems.push({
      id: 99001,
      name: "Тестовая книга",
      category: "Книги",
      kind: "book",
      date: window.testDay,
      rating: null,
      review: "Описание",
    });
    window.testRuntime.applyRemote(d);
  });
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.locator("#project-list-toggle").click();
  const option = p.locator(".project-option:visible").last(),
    box = await option.boundingBox();
  assert.ok(
    await p.evaluate(
      ({ x, y }) =>
        !!document.elementFromPoint(x, y)?.closest(".project-option"),
      { x: box.x + 10, y: box.y + box.height / 2 },
    ),
    "Project list not clipped by hero",
  );
  await p.screenshot({ path: out + "/project-menu.png" });
  await p.keyboard.press("Escape");
  await p.locator("#project-workflow-open").click();
  const statuses = p.locator(".workflow-group").nth(0),
    priorities = p.locator(".workflow-group").nth(1);
  await statuses
    .getByRole("button", { name: "+ Добавить", exact: true })
    .click();
  await statuses
    .locator(".workflow-row")
    .last()
    .locator("input")
    .first()
    .fill("Проверка");
  // Stage phase is a single 'completion stage' checkbox now; new stages are planned.
  await priorities
    .getByRole("button", { name: "+ Добавить", exact: true })
    .click();
  await priorities
    .locator(".workflow-row")
    .last()
    .locator("input")
    .first()
    .fill("Срочно");
  await priorities
    .locator(".workflow-row")
    .last()
    .locator('input[type="color"]')
    .evaluate((e) => {
      e.value = "#e06090";
      e.dispatchEvent(new Event("input", { bubbles: true }));
    });
  // Priority rank follows list order; there is no per-row level select anymore.
  await p.screenshot({ path: out + "/workflow-settings.png" });
  await p
    .locator("#project-workflow-dialog")
    .getByRole("button", { name: "Сохранить", exact: true })
    .click();
  let doc = await p.evaluate(() => window.testRuntime.snapshot());
  const project = doc.data.projects.find(
    (x) => x.id === doc.data.selectedProjectId,
  );
  assert.equal(project.workflow.statuses.length, 4);
  assert.equal(project.workflow.priorities.length, 5);
  const status = project.workflow.statuses.at(-1),
    priority = project.workflow.priorities.at(-1);
  assert.equal(priority.color, "#e06090");
  await p
    .locator(".project-stage-select")
    .first()
    .evaluate((e, v) => {
      // Native select is hidden behind the rounded control; drive it directly.
      e.value = v;
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }, status.id);
  await p
    .locator(".project-priority-select")
    .first()
    .evaluate((e, v) => {
      // Native select is hidden behind the rounded control; drive it directly.
      e.value = v;
      e.dispatchEvent(new Event("change", { bubbles: true }));
    }, priority.id);
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  assert.ok(
    [...doc.data.tasks, ...doc.data.events].some(
      (x) => x.workflowStatus === status.id && !x.done,
    ),
  );
  await p.reload();
  await p.locator("#project-workflow-open").waitFor({ state: "attached" });
  assert.ok(
    await p
      .locator(".project-column-head")
      .filter({ hasText: "Проверка" })
      .count(),
  );
  await p.locator("#project-task-add").click();
  assert.equal(await p.locator("#capture-priority option").count(), 5);
  await p.locator("#capture-dialog [data-close]").first().click();
  // Undoing the deletion of a project returns its tasks and their own stages.
  const contents = () =>
    p.evaluate(() => {
      const { data } = window.testRuntime.snapshot();
      return [...data.tasks, ...data.events]
        .map((x) => [x.id, x.context, x.workflowStatus, x.done].join("|"))
        .sort();
    });
  const full = await contents(),
    inProject = (rows) =>
      rows.filter((row) => row.split("|")[1] === project.name).length;
  assert.ok(inProject(full) > 0);
  await p.evaluate(() => document.querySelector("#project-remove").click());
  assert.match(
    await p.locator("#project-delete-dialog").innerText(),
    /перейдут в «Задачи без проекта»/,
  );
  await p.locator("#project-delete-confirm").click();
  assert.equal(inProject(await contents()), 0);
  await p.getByRole("button", { name: "Отменить", exact: true }).click();
  assert.deepEqual(await contents(), full);
  // Topic at capture; conversion removes source, undo restores it.
  await p.locator('[data-page="thoughts"]:visible').first().click();
  await p.locator("#thought-feed-capture").fill("Мысль для преобразования");
  await p.locator("#thought-capture-topic").fill("Работа");
  await p.locator('[data-thought-action="capture"]').click();
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  const thought = doc.data.thoughts.find(
    (x) => x.title === "Мысль для преобразования",
  );
  assert.equal(thought.topic, "Работа");
  await p
    .locator(".thought-feed-note")
    .filter({ hasText: thought.title })
    .click();
  await p.locator(".thought-convert summary").click();
  await p.locator('[data-thought-action="task"]').click();
  await p.screenshot({ path: out + "/thought-conversion-form.png" });
  const panel = p.locator("#thought-feed-panel");
  await panel.locator('[data-thought-action="submit-panel"]').click();
  doc = await p.evaluate(() => window.testRuntime.snapshot());
  assert.ok(!doc.data.thoughts.some((x) => x.id === thought.id));
  assert.ok(
    [...doc.data.tasks, ...doc.data.events].some(
      (x) => x.sourceThoughtId === thought.id,
    ),
  );
  // Filtered empty-query search replaces All tasks.
  await p
    .locator(".header-actions")
    .getByRole("button", { name: "Поиск", exact: true })
    .click();
  await p.locator(".global-search-more > summary").click();
  await p.locator("#search-kind").selectOption("task");
  assert.ok(await p.locator(".search-result").count());
  assert.ok(
    (await p.locator(".search-result").allTextContents()).every((x) =>
      x.includes("Задача"),
    ),
  );
  const found = await p.locator(".search-result strong").first().textContent();
  await p.locator("#search-dialog input[type=search]").first().fill(found);
  await p.locator(".search-result strong mark").first().waitFor();
  assert.equal(
    await p.locator(".search-result strong mark").first().textContent(),
    found,
    "the found words are marked in the title",
  );
  const searchedProject = doc.data.projects.find((x) =>
    doc.data.tasks.some(
      (task) => task.context === x.name && !task.title.includes(x.name),
    ),
  ).name;
  await p
    .locator("#search-dialog input[type=search]")
    .first()
    .fill(searchedProject);
  await p.locator(".search-result small mark").first().waitFor();
  assert.equal(
    await p.locator(".search-result small mark").first().textContent(),
    searchedProject,
    "a task found by its project says which one",
  );
  await p.locator("#search-dialog .close").click();
  await p.locator('[data-page="life"]:visible').first().click();
  await p.locator('[data-life-tab="sleep"]:visible').first().click();
  assert.ok(await p.locator("#sleep-note").isVisible());
  assert.equal(await p.locator(".sleep-quick-hours").isVisible(), false);
  await p.screenshot({ path: out + "/sleep.png" });
  await p.locator('[data-page="archive"]:visible').first().click();
  await p.locator("#db-collection-toggle").click();
  assert.ok(await p.locator("#archive-category-add").isVisible());
  await p.screenshot({ path: out + "/collections-menu.png" });
  const category = p.locator(".archive-category:visible").first();
  assert.ok(await category.count());
  await category.click();
  assert.ok(await p.locator("#archive-item-add").isVisible());
  await p.locator('[data-database-view="materials"]').click();
  await p.locator('[data-database-view="archive"]').click();
  assert.ok(
    ["Книги", "Фильмы"].includes(
      await p.locator("#archive-category-title").innerText(),
    ),
  );
  await p.evaluate(() => {
    window.testServices.saveFile = async (n, t, c) => {
      window.followupExport = c;
      return true;
    };
    document.querySelector("#backup-download").click();
  });
  await p.waitForFunction(() => window.followupExport);
  const exported = await p.evaluate(() => JSON.parse(window.followupExport));
  assert.ok(
    exported.data.projects.some((x) => x.workflow?.statuses.length === 4),
  );
  await p.locator("#backup-file").setInputFiles({
    name: "roundtrip.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await p.waitForFunction(
    () => !document.querySelector("#backup-preview").hidden,
  );
  await p.locator("#backup-preview .button-primary").evaluate((e) => e.click());
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.projects,
    exported.data.projects,
  );
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks,
    exported.data.tasks,
  );
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.thoughts,
    exported.data.thoughts,
  );
  const invalid = structuredClone(exported);
  invalid.data.projects.find((x) => x.workflow).workflow.statuses[0].phase =
    "invalid";
  const preserved = await p.evaluate(() => window.testRuntime.snapshot());
  await p.locator("#backup-file").setInputFiles({
    name: "invalid-workflow.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(invalid)),
  });
  await p.waitForFunction(() =>
    document.querySelector("#backup-status").textContent.includes("Некоррект"),
  );
  assert.deepEqual(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.projects,
    preserved.data.projects,
  );
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium synthetic data: unclipped menu, removed entries, desktop scale, configurable workflow + reload + form options + JSON roundtrip, thought topic/conversion removal, filtered search, exposed sleep fields and collection dropdown. Native services mocked.",
      },
      null,
      2,
    ),
  );
} finally {
  await b.close();
}

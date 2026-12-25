import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const out =
    (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
    "/task-interaction-qa",
  b = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "C:/Program Files/Google/Chrome/Application/chrome.exe",
  }),
  p = await b.newPage({ viewport: { width: 1280, height: 950 } });
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator("[data-page=projects]:visible").first().click();
  let d = await p.evaluate(() => window.testRuntime.snapshot());
  const project = d.data.projects.find(
      (x) => x.id === d.data.selectedProjectId,
    ),
    task = d.data.tasks.find((x) => x.context === project.name && !x.done);
  const row = () => p.locator(`.project-board-card[data-item-id="${task.id}"]`);
  const save = async (prefix) => {
    await p.locator("#" + prefix + "-form button[type=submit]").click();
  };
  await row().locator(".project-item-name").click();
  assert.ok(await p.locator("#task-stage").count());
  await p.locator("#task-stage").selectOption("active", { force: true });
  await save("task");
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    d.data.tasks.find((x) => x.id === task.id).workflowStatus,
    "active",
  );
  await row().locator(".project-item-name").click();
  await p.locator("#task-stage").selectOption("done", { force: true });
  await save("task");
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(d.data.tasks.find((x) => x.id === task.id).done, true);
  await row()
    .locator(".task-check")
    .evaluate((e) => e.click());
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    d.data.tasks.find((x) => x.id === task.id).workflowStatus,
    "active",
  );
  await row().locator(".project-item-name").click();
  const color = await p.evaluate(async () => {
    const original = window.testServices.persist;
    let calls = 0;
    window.testServices.persist = (d) => {
      calls++;
      original(d);
    };
    const before = window.testRuntime
      .snapshot()
      .data.tasks.map((x) => [x.id, x.tone]);
    const start = performance.now();
    document.querySelector("#task-form [data-tone-value=scarlet]").click();
    await new Promise((r) =>
      requestAnimationFrame(() => requestAnimationFrame(r)),
    );
    const result = {
      ms: performance.now() - start,
      calls,
      pressed: document
        .querySelector("#task-form [data-tone-value=scarlet]")
        .getAttribute("aria-pressed"),
      unchanged:
        JSON.stringify(before) ===
        JSON.stringify(
          window.testRuntime.snapshot().data.tasks.map((x) => [x.id, x.tone]),
        ),
    };
    window.testServices.persist = original;
    return result;
  });
  assert.equal(color.calls, 0);
  assert.equal(color.pressed, "true");
  assert.equal(color.unchanged, true);
  await save("task");
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(d.data.tasks.find((x) => x.id === task.id).tone, "scarlet");
  await p.evaluate(
    ({ name }) => {
      const d = window.testRuntime.snapshot();
      d.data.events.push({
        id: 99001,
        title: "Event stage",
        date: window.testDay,
        start: "09:00",
        end: "10:00",
        context: name,
        done: false,
        status: "planned",
        tone: "sun",
      });
      window.testRuntime.applyRemote(d);
    },
    { name: project.name },
  );
  const ev = p.locator('.project-board-card[data-item-id="99001"]');
  await ev.locator(".project-item-name").click();
  await p.locator("#event-stage").selectOption("active", { force: true });
  await save("event");
  d = await p.evaluate(() => window.testRuntime.snapshot());
  assert.equal(
    d.data.events.find((x) => x.id === 99001).workflowStatus,
    "active",
  );
  await p.evaluate((id) => {
    const d = window.testRuntime.snapshot();
    d.data.tasks.find((x) => x.id === id).title =
      "Длинное название задачи ".repeat(8);
    window.testRuntime.applyRemote(d);
  }, task.id);
  for (const width of [360, 432, 1280]) {
    await p.setViewportSize({ width, height: 950 });
    await p.locator("[data-project-view=list]").click();
    for (const font of ["system", "libron", "soft"]) {
      await p.locator("#font-select").evaluate((e, v) => {
        e.value = v;
        e.dispatchEvent(new Event("change", { bubbles: true }));
      }, font);
      await p.evaluate(() => document.fonts.ready);
      const metrics = await row().evaluate((e) => {
        const name = e.querySelector(".project-item-name"),
          range = new Range();
        range.selectNodeContents(name);
        const r = range.getClientRects()[0],
          c = e.querySelector(".task-check").getBoundingClientRect(),
          s = e
            .querySelector(".project-status-control .project-property-tag")
            .getBoundingClientRect(),
          b = e.querySelector(
            ".project-priority-control .project-property-tag",
          ),
          br = b.getBoundingClientRect(),
          caption = b.querySelector(".control-caption").getBoundingClientRect();
        return {
          row: [
            c.y + c.height / 2,
            s.y + s.height / 2,
            br.y + br.height / 2,
            r.y + r.height / 2,
          ],
          number: [
            Math.abs(caption.x + caption.width / 2 - br.x - br.width / 2),
            Math.abs(caption.y + caption.height / 2 - br.y - br.height / 2),
          ],
        };
      });
      // On a narrow phone the stage stands under the name.
      if (width <= 420) {
        const [stage] = metrics.row.splice(1, 1);
        assert.ok(stage > metrics.row[0] + 20, "The stage is under the name");
      }
      assert.ok(
        Math.max(...metrics.row) - Math.min(...metrics.row) < 4,
        JSON.stringify({ width, font, metrics }),
      );
      assert.ok(
        metrics.number.every((x) => x < 1),
        JSON.stringify(metrics),
      );
    }
    await p.screenshot({ path: out + `/aligned-${width}.png` });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/browser-result.json",
    JSON.stringify(
      { color, stage: true, event: true, alignment: true },
      null,
      2,
    ),
  );
  console.log(
    "PASS task/event editor stages, done/undo, transient tone no persistence, saved tone, row and badge centers in 3 fonts/widths",
    color,
  );
} finally {
  await b.close();
}

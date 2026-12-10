import { chromium } from "playwright";
import assert from "node:assert/strict";

// Documents saved before 0.4.57 call the system section "Задачи без проекта и
// даты"; they must load, and the section and its tasks move to the new name.
const legacy = "Задачи без проекта и даты";
const current = "Задачи без проекта";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.evaluate(
    ({ legacy }) => {
      const d = window.testRuntime.snapshot();
      const personal = d.data.projects.find((x) => x.system === "unassigned");
      personal.name = legacy;
      personal.description =
        "Задачи без проекта. Дату выполнения можно назначить позже.";
      d.data.tasks = [
        {
          ...d.data.tasks[0],
          id: 9101,
          title: "Старая личная задача",
          context: legacy,
        },
      ];
      window.testRuntime.applyRemote(d);
    },
    { legacy },
  );
  await p.reload();
  await p.waitForFunction(() => !!window.testRuntime);
  const doc = await p.evaluate(() => window.testRuntime.snapshot());
  const personal = doc.data.projects.find((x) => x.system === "unassigned");
  assert.equal(personal.name, current);
  assert.equal(personal.description, "Дату выполнения можно назначить позже.");
  assert.ok(!doc.data.projects.some((x) => x.name === legacy));
  assert.equal(
    doc.data.tasks.find((x) => x.id === 9101)?.context,
    current,
    "task follows the renamed section",
  );
  await p.locator('[data-page="projects"]:visible').first().click();
  assert.ok(
    (await p.locator("#projects-screen").textContent()).includes(current),
  );
  assert.deepEqual(errors, []);
  console.log("Legacy system section renamed with its tasks PASS");
} finally {
  await b.close();
}

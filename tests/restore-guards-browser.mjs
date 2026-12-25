// Restoring a copy and taking it back: nothing outside of the copy may be
// deleted, later work is never lost, and a record with a strange date does not
// make the whole copy useless.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
let checks = 0;
const equal = (actual, expected, message) => {
  assert.deepEqual(actual, expected, message);
  checks++;
};
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } }),
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  const data = () => p.evaluate(() => window.testRuntime.snapshot().data),
    copy = (change = () => {}) =>
      p
        .evaluate(() =>
          JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
        )
        .then((snapshot) => {
          change(snapshot.data);
          return JSON.stringify({
            format: "life-os-backup",
            schemaVersion: 1,
            createdAt: new Date().toISOString(),
            ...snapshot,
          });
        }),
    choose = async (text) => {
      if (!(await p.locator("#settings-dialog").isVisible()))
        await p.locator(".settings-link").first().click();
      await p.locator("#settings-tab-data").click();
      await p
        .locator("#settings-panel-data > .settings-disclosure")
        .first()
        .evaluate((node) => (node.open = true));
      await p.locator("#backup-file").setInputFiles({
        name: "copy.json",
        mimeType: "application/json",
        buffer: Buffer.from(text),
      });
    },
    restore = async (text) => {
      await choose(text);
      await p.locator("#backup-preview .button-primary").click();
      await p.waitForFunction(() =>
        document
          .querySelector("#backup-status")
          .textContent.includes("восстановлены"),
      );
    },
    close = () => p.locator("#settings-dialog .close").click(),
    addTask = async (title) => {
      await p.locator('[data-page="home"]:visible').first().click();
      await p.locator("#home-add").click();
      await p.locator("#task-add").click();
      await p.fill("#capture-text", title);
      await p.locator('#capture-form button[type="submit"]').click();
      await p.waitForTimeout(100);
    },
    undo = () =>
      p.locator("#backup-undo").evaluate((node) => {
        node.closest("button").click();
      }),
    status = () => p.locator("#backup-status").textContent();

  // The copy was made before two events came from the calendar.
  const older = await copy();
  await p.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    for (const id of ["a", "b"])
      next.data.events.push({
        id: next.data.nextId++,
        title: "Событие календаря " + id,
        context: "Проверка",
        date: window.testDay,
        start: "10:00",
        end: "11:00",
        tone: "winter",
        done: false,
        source: { provider: "google", connection: "primary", id, etag: "1" },
      });
    window.testRuntime.applyRemote(next);
  });
  await p.locator('[data-page="home"]:visible').first().click();
  equal((await data()).events.filter((item) => item.source).length, 2);
  await restore(older);
  equal((await data()).events.filter((item) => item.source).length, 0);
  equal(
    (await data()).calendarDeleted || [],
    [],
    "the events missing in a copy are not deleted in the calendar itself",
  );

  // Taking the restore back at once returns everything.
  equal(await p.locator("#backup-undo").isVisible(), true, "undo is offered");
  await undo();
  equal((await data()).events.filter((item) => item.source).length, 2);
  equal((await data()).calendarDeleted || [], []);

  // Only looking around does not count as a change.
  await restore(older);
  await close();
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.locator('[data-page="home"]:visible').first().click();
  await undo();
  equal((await data()).events.filter((item) => item.source).length, 2);

  // After new work the button refuses, because it would throw the work away.
  await restore(older);
  await close();
  await addTask("Новое дело");
  await undo();
  equal(
    (await data()).tasks.some((item) => item.title === "Новое дело"),
    true,
    "the new task is still there",
  );
  assert.match(await status(), /другие изменения/);
  checks++;

  // Deleting an event by hand is still sent to the calendar.
  await p.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    next.data.events.push({
      id: next.data.nextId++,
      title: "Удалить",
      context: "Проверка",
      date: window.testDay,
      start: "10:00",
      end: "11:00",
      tone: "winter",
      done: false,
      source: { provider: "google", connection: "primary", id: "c", etag: "1" },
    });
    window.testRuntime.applyRemote(next);
  });
  await p.locator('[data-page="home"]:visible').first().click();
  await p
    .locator(".event:visible", { hasText: "Удалить" })
    .locator(".event-open")
    .click();
  await p.locator("#event-delete").click();
  await p.waitForTimeout(100);
  equal(
    (await data()).calendarDeleted.map((item) => item.title),
    ["Удалить"],
    "a deletion by the person is passed on",
  );

  // Copies with the year typed as "26" and with a project under a service name.
  await restore(
    await copy((next) => {
      next.tasks.push({
        id: 801,
        title: "Год из двух цифр",
        context: "Личное",
        date: "0026-12-24",
        done: false,
      });
      next.projects.push({
        id: 800,
        name: "Личное",
        description: "",
        tone: "sun",
      });
    }),
  );
  await close();
  const restored = await data(),
    odd = restored.tasks.find((item) => item.id === 801);
  equal(odd.date, "0026-12-24", "the date is kept as it was written");
  const own = restored.projects.find((item) => item.id === 800);
  assert.ok(own, "the project is there");
  equal(
    restored.projects.some((item) => item.name === odd.context),
    true,
    "its task has a project",
  );
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.waitForTimeout(150);
  equal(
    (await data()).tasks.find((item) => item.id === 801).title,
    "Год из двух цифр",
  );

  // Such a name is refused in the form.
  await p.locator("#project-list-toggle").click();
  await p.locator("#project-add").click();
  await p.fill("#project-new-name", "Личное");
  await p.locator('#project-form button[type="submit"]').click();
  assert.match(await p.locator("#project-error").textContent(), /Личные дела/);
  checks++;
  await p.locator("#project-form .close").click();
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

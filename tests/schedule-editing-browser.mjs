// Everything that moves, copies or deletes schedule entries: the last minutes
// of a day, taking a drag back, thoughts linked to a task, whole series, work
// through midnight and the keyboard.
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
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  const days = await p.evaluate(() => {
    const day = (offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString("en-CA");
    };
    const base = { context: "Проверка", tone: "sun", done: false },
      next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    next.data.nextId = 1000;
    next.data.tasks = [
      { id: 2, title: "Дело с мыслью", date: day(0), duration: 60, ...base },
      { id: 3, title: "Сделано", date: day(0), ...base, done: true },
      { id: 5, title: "Первое", date: day(0), order: 1, ...base },
      { id: 6, title: "Второе", date: day(0), order: 2, ...base },
    ];
    next.data.events = [
      { id: 21, title: "Встреча", start: "10:00", end: "11:00", date: day(0) },
      { id: 22, title: "Поздно", start: "20:00", end: "21:30", date: day(0) },
      {
        id: 23,
        title: "Весь день",
        start: "00:00",
        end: "24:00",
        date: day(5),
      },
      {
        id: 24,
        title: "Вчерашнее",
        start: "10:00",
        end: "11:00",
        date: day(-1),
      },
      ...[0, 1, 2, 3, 4].map((n) => ({
        id: 30 + n,
        title: "Серия",
        start: "12:00",
        end: "13:00",
        date: day(7 + n),
        repeat: { frequency: "daily", until: day(11), mode: "calendar" },
        seriesId: 30,
        repeatKey: "series",
        repeatIndex: n,
        repeatInstanceKey: "series:" + n,
      })),
    ].map((item) => ({ ...base, ...item }));
    next.data.thoughts = [
      {
        id: 4,
        title: "Мысль о деле",
        body: "",
        context: "Проверка",
        date: day(0),
        links: [{ kind: "task", id: 2 }],
      },
    ];
    window.testRuntime.applyRemote(next);
    return Object.fromEntries(
      Array.from({ length: 45 }, (_, i) => [i - 2, day(i - 2)]),
    );
  });
  const data = () => p.evaluate(() => window.testRuntime.snapshot().data),
    event = async (id) => {
      const item = (await data()).events.find((row) => row.id === id);
      return item && [item.date, item.start, item.end, item.duration];
    },
    links = async () => (await data()).thoughts[0].links,
    show = async (day) => {
      await p.locator("#calendar-date").evaluate((node, day) => {
        node.value = day;
        node.dispatchEvent(new Event("change", { bubbles: true }));
      }, day);
      await p.waitForTimeout(150);
    },
    set = (selector, value) =>
      p.locator(selector).evaluate((node, value) => {
        node.value = value;
        node.dispatchEvent(new Event("input", { bubbles: true }));
        node.dispatchEvent(new Event("change", { bubbles: true }));
      }, value),
    hour = () =>
      p.evaluate(() => document.querySelector("#timeline").offsetHeight / 72),
    // Puts the hour of the shown day near the upper edge of the grid.
    scroll = async (value) => {
      await p.evaluate((value) => {
        const grid = document.querySelector("#timeline-window");
        grid.scrollTop =
          ((24 + value) * document.querySelector("#timeline").offsetHeight) /
          72;
      }, value);
      await p.waitForTimeout(250);
    },
    drag = async (selector, dx, dy, release = true) => {
      const box = await p.locator(selector).first().boundingBox(),
        x = box.x + Math.min(200, box.width / 2),
        y = box.y + Math.min(24, box.height / 2);
      await p.mouse.move(x, y);
      await p.mouse.down();
      for (let i = 1; i <= 10; i++)
        await p.mouse.move(x + (dx * i) / 10, y + (dy * i) / 10);
      if (release) await p.mouse.up();
      await p.waitForTimeout(120);
    },
    undo = async () => {
      await p.locator(".global-notice:visible button").first().click();
      await p.waitForTimeout(120);
    };
  await p.locator('[data-page="home"]:visible').first().click();
  await show(days[0]);

  // A drag can be taken back, both by Escape and afterwards.
  await scroll(9);
  const step = await hour();
  await drag('.event[data-event-id="21"]', 0, 2 * step);
  equal(await event(21), [days[0], "12:00", "13:00", 60], "moved by two hours");
  await undo();
  equal((await event(21)).slice(0, 3), [days[0], "10:00", "11:00"], "undone");
  await scroll(9);
  await drag('.event[data-event-id="21"]', 0, 2 * step, false);
  equal(await p.locator(".calendar-drag-ghost").count(), 1, "being dragged");
  await p.keyboard.press("Escape");
  equal(await p.locator(".calendar-drag-ghost").count(), 0, "Escape drops it");
  await p.mouse.up();
  await p.waitForTimeout(120);
  equal((await event(21)).slice(0, 3), [days[0], "10:00", "11:00"], "in place");
  equal(await p.locator(".overlay:visible").count(), 0, "no window opened");
  // Another program took the focus in the middle of a drag.
  await drag('.event[data-event-id="21"]', 0, step, false);
  await p.evaluate(() => window.dispatchEvent(new Event("blur")));
  equal(await p.locator(".calendar-drag-ghost").count(), 0, "nothing is left");
  await p.mouse.up();
  equal((await event(21)).slice(0, 3), [days[0], "10:00", "11:00"], "in place");

  // The end of a day is 24:00, and the larger half decides about the day.
  await scroll(18);
  await drag('.event[data-event-id="22"]', 0, 2.5 * step);
  equal(await event(22), [days[0], "22:30", "24:00", 90], "until midnight");
  await scroll(18);
  await drag('.event[data-event-id="22"]', 0, 0.5 * step);
  equal(await event(22), [days[0], "22:30", "24:00", 90], "stays in its day");
  await scroll(21);
  await drag('.event[data-event-id="22"]', 0, 2 * step);
  equal(await event(22), [days[1], "00:30", "02:00", 90], "into the next day");
  await show(days[5]);
  await scroll(9);
  const area = await p.locator("#timeline-window").boundingBox();
  await p.mouse.move(area.x + 300, area.y + 200);
  await p.mouse.down();
  await p.mouse.move(area.x + 320, area.y + 202, { steps: 6 });
  await p.mouse.up();
  await p.waitForTimeout(120);
  equal(
    (await event(23)).slice(0, 3),
    [days[5], "00:00", "24:00"],
    "an entry for the whole day does not slip into the evening before",
  );

  // A thought follows its task into the schedule and back.
  await show(days[0]);
  await scroll(14);
  const row = await p.locator('.task[data-task-id="2"]').boundingBox(),
    grid = await p.locator("#timeline-window").boundingBox();
  await p.mouse.move(row.x + row.width / 2, row.y + row.height / 2);
  await p.mouse.down();
  await p.mouse.move(grid.x + 300, grid.y + 120, { steps: 12 });
  await p.mouse.up();
  await p.waitForTimeout(150);
  const placed = (await data()).events.find((x) => x.title === "Дело с мыслью");
  assert.ok(placed, "the task became an entry of the schedule");
  equal(await links(), [{ kind: "event", id: placed.id }], "the link moved");
  await undo();
  equal(await links(), [{ kind: "task", id: 2 }], "and came back");
  assert.ok((await data()).tasks.some((x) => x.id === 2));

  // One tick for one task, however fast the second click comes.
  const tick = await p
    .locator('.task[data-task-id="5"] .task-check')
    .first()
    .boundingBox();
  await p.mouse.dblclick(tick.x + tick.width / 2, tick.y + tick.height / 2);
  await p.waitForTimeout(150);
  equal(
    (await data()).tasks
      .filter((x) => x.done)
      .map((x) => x.id)
      .sort(),
    [3, 5],
    "a double click does not finish the next task",
  );

  // The keyboard stays on the entry that was changed; Tab stays in the day.
  await scroll(9);
  await p.locator('.event[data-event-id="21"] .event-resize').focus();
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(100);
  await p.keyboard.press("ArrowDown");
  await p.waitForTimeout(100);
  equal(
    await p.evaluate(() => [
      document.activeElement.className.split(" ")[0],
      document.activeElement.closest("[data-event-id]")?.dataset.eventId,
    ]),
    ["event-resize", "21"],
    "the focus is where it was",
  );
  equal((await event(21))[2], "11:10", "both presses counted");
  equal(
    await p.evaluate(() =>
      ["21", "24"].map((id) =>
        [
          ...document.querySelectorAll(`.event[data-event-id="${id}"] button`),
        ].some((node) => node.tabIndex >= 0),
      ),
    ),
    [true, false],
    "Tab goes through the open day only",
  );

  // A series: moved records keep their time, deleting asks for all of them.
  await p.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    Object.assign(
      next.data.events.find((item) => item.id === 32),
      { start: "15:00", end: "16:00" },
    );
    window.testRuntime.applyRemote(next);
  });
  const series = async () =>
    (await data()).events
      .filter((item) => item.repeatKey === "series")
      .map((item) => item.title + " " + item.start);
  await show(days[8]);
  await scroll(10);
  await p.locator('.event[data-event-id="31"] .event-open').click();
  await p.fill("#event-name", "Новая");
  await set("#event-series-scope", "pending");
  await p.locator('#event-form button[type="submit"]').click();
  await p.waitForTimeout(150);
  equal(
    await series(),
    ["Новая 12:00", "Новая 12:00", "Новая 15:00", "Новая 12:00", "Новая 12:00"],
    "a new name leaves the times alone",
  );
  await p.locator('.event[data-event-id="31"] .event-open').click();
  await set("#event-series-scope", "pending");
  await p.locator("#event-delete").click();
  await p.waitForTimeout(150);
  equal((await series()).length, 0, "the whole series is deleted");
  await undo();
  equal((await series()).length, 5, "and comes back whole");

  // Work through midnight continues on the next day.
  await show(days[0]);
  await p.locator("#home-add").click();
  await p.locator("#task-add").click();
  await p.fill("#capture-text", "Ночная смена");
  await set("#capture-date", days[1]);
  await set("#capture-time", "23:30");
  await set("#capture-duration", "60");
  await p.locator('#capture-form button[type="submit"]').click();
  await p.waitForTimeout(150);
  equal(
    (await data()).events
      .filter((item) => item.title === "Ночная смена")
      .map((item) => [item.date, item.start, item.end, item.duration]),
    [
      [days[1], "23:30", "24:00", 30],
      [days[2], "00:00", "00:30", 30],
    ],
    "nothing of the hour is lost",
  );

  // The month shows what lies on its grey days as well.
  await p.locator("#month-toggle").click();
  await p.waitForTimeout(200);
  const wrong = await p.evaluate(() => {
    const events = window.testRuntime.snapshot().data.events,
      cells = [...document.querySelectorAll(".month-day")],
      first = new Date(
        document.querySelector("#calendar-date").value.slice(0, 7) +
          "-01T12:00:00",
      );
    // The grid starts with the Monday of the first week.
    first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
    return cells.flatMap((cell, index) => {
      const date = new Date(first);
      date.setDate(date.getDate() + index);
      const day = date.toLocaleDateString("en-CA"),
        busy = events.some((item) => item.date === day);
      return busy === (cell.dataset.level === "0")
        ? [day + " " + cell.dataset.outside]
        : [];
    });
  });
  equal(wrong, [], "every day of the grid shows its own load");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

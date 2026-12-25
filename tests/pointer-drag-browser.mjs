// With a mouse the whole row is dragged and no grips are drawn; on a touch
// screen the grips stay and a finger on the text moves nothing.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const URL = "http://127.0.0.1:5180/tests/browser-harness.html";
const GRIPS =
  ".task-drag:visible,.event-grip:visible,.project-drag-handle:visible";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
async function open(options) {
  const c = await b.newContext(options),
    p = await c.newPage(),
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(URL);
  await p.waitForFunction(() => !!window.testRuntime);
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      now = new Date(),
      day = [
        now.getFullYear(),
        String(now.getMonth() + 1).padStart(2, "0"),
        String(now.getDate()).padStart(2, "0"),
      ].join("-"),
      context = d.data.projects[0].name;
    d.data.selectedDate = day;
    d.data.tasks = [1, 2, 3].map((n) => ({
      id: 95000 + n,
      title: "Дело " + n,
      context,
      done: false,
      status: "planned",
      description: "",
      date: day,
      order: n,
    }));
    d.data.events = [
      {
        id: 96001,
        title: "Встреча",
        date: day,
        start: "03:00",
        end: "04:00",
        context,
        done: false,
      },
    ];
    d.data.archiveCategories = ["Альфа", "Бета", "Гамма", "Дельта"];
    window.testRuntime.applyRemote(d);
  });
  await p.locator('[data-page="home"]:visible').first().click();
  return { c, p, errors };
}
const data = (p) => p.evaluate(() => window.testRuntime.snapshot().data);
const centre = async (node) => {
  await node.scrollIntoViewIfNeeded();
  const r = await node.boundingBox();
  return [r.x + r.width / 2, r.y + r.height / 2];
};
try {
  {
    const { c, p, errors } = await open({
      viewport: { width: 1440, height: 900 },
    });
    const drag = async (x, y, X, Y) => {
      await p.mouse.move(x, y);
      await p.mouse.down();
      await p.mouse.move((x + X) / 2, (y + Y) / 2, { steps: 6 });
      await p.mouse.move(X, Y, { steps: 6 });
      await p.mouse.up();
      await p.waitForTimeout(250);
    };
    assert.equal(await p.locator(GRIPS).count(), 0, "no grips with a mouse");
    await p.locator("#day-toggle").click();

    // The tick, the name and the time of an event are on one line.
    const event = p.locator('.event:has-text("Встреча")');
    await event.scrollIntoViewIfNeeded();
    const lines = await event.evaluate((node) =>
      [".event-completion", ".event-name", ".event-time"].map((selector) => {
        const r = node.querySelector(selector).getBoundingClientRect();
        return r.top + r.height / 2;
      }),
    );
    assert.ok(
      Math.max(...lines) - Math.min(...lines) <= 1.5,
      "event content shares one centre line: " + lines,
    );

    // A click still opens the editor, a drag moves and does not open it.
    await event.locator(".event-open").click();
    assert.equal(await p.locator(".overlay:visible").count(), 1);
    await p.keyboard.press("Escape");
    await p
      .locator(".overlay:visible")
      .waitFor({ state: "detached" })
      .catch(() => {});
    let [x, y] = await centre(event.locator(".event-name"));
    const hour = (await p.locator(".hour").first().boundingBox()).height;
    await drag(x, y, x, y + hour);
    assert.equal((await data(p)).events[0].start, "04:00", "event moved");
    assert.equal(await p.locator(".overlay:visible").count(), 0);

    // The task itself is dropped on the schedule.
    const title = p.locator('.task:has-text("Дело 1") .task-title');
    [x, y] = await centre(title);
    const slot = await p.locator(".hour").nth(7).boundingBox();
    const view = await p.evaluate(() => window.innerHeight);
    assert.ok(slot.y > 0 && slot.y < view, "the drop hour is on the screen");
    await drag(x, y, slot.x + slot.width / 2, slot.y + 4);
    const planned = (await data(p)).events.find((e) => e.title === "Дело 1");
    assert.ok(planned, "task became an event");
    assert.equal(await p.locator(".overlay:visible").count(), 0);

    // Collections are reordered by the row.
    await p.locator('[data-page="archive"]:visible').first().click();
    const before = (await data(p)).archiveCategories;
    assert.ok(before.length > 2);
    await p.locator("#db-collection-toggle").click();
    const rows = p.locator(".db-collection-row:visible");
    const first = await rows.nth(0).boundingBox(),
      third = await rows.nth(2).boundingBox();
    await drag(
      first.x + 60,
      first.y + first.height / 2,
      third.x + 60,
      third.y + third.height / 2,
    );
    const after = (await data(p)).archiveCategories;
    assert.notDeepEqual(after, before, "collection moved");
    assert.deepEqual([...after].sort(), [...before].sort(), "none is lost");

    assert.deepEqual(errors, []);
    await c.close();
  }
  {
    const { c, p, errors } = await open({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const grips = p.locator(".task .task-drag:visible");
    assert.equal(await grips.count(), 3, "grips stay on a touch screen");
    const cdp = await c.newCDPSession(p),
      title = p.locator('.task:has-text("Дело 2") .task-title'),
      [x, y] = await centre(title);
    const touch = (type, points) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
    const order = (d) => JSON.stringify([d.tasks, d.events]);
    const before = order(await data(p));
    await touch("touchStart", [{ x, y }]);
    for (let i = 1; i <= 8; i++) {
      await touch("touchMove", [{ x, y: y - i * 15 }]);
      await p.waitForTimeout(16);
    }
    await touch("touchEnd", []);
    await p.waitForTimeout(250);
    assert.equal(order(await data(p)), before, "a swipe moves no task");
    await p.locator('[data-page="thoughts"]:visible').first().click();
    const row = await p.locator(".thought-feed-capture-footer").boundingBox(),
      save = await p
        .locator('.thought-feed-capture-footer [data-thought-action="capture"]')
        .boundingBox();
    assert.ok(
      Math.abs(row.x + row.width - save.x - save.width) <= 1,
      "the save button stays on the right without the keyboard hint",
    );
    assert.deepEqual(errors, []);
    await c.close();
  }
  // A window of any size is filled: more hours on a tall screen, no page
  // scrolling and no empty band under the cards.
  for (const [width, height, hours] of [
    [2560, 1377, 10],
    [1920, 1040, 7],
    [1440, 900, 6],
  ]) {
    const { c, p, errors } = await open({ viewport: { width, height } }),
      size = width + "x" + height;
    const seen = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect(),
        [from, to] = document
          .querySelector("#range-caption")
          .textContent.match(/\d\d:\d\d/g)
          .map((t) => +t.slice(0, 2) + +t.slice(3) / 60);
      return {
        overflow: document.documentElement.scrollHeight - innerHeight,
        gap: innerHeight - box(".calendar").bottom,
        named: Math.round((to - from + 24) % 24),
        shown: Math.round(
          box("#timeline-window").height / box("#timeline .hour").height,
        ),
      };
    });
    assert.ok(seen.overflow <= 0, size + " page overflow " + seen.overflow);
    assert.ok(seen.gap >= 0 && seen.gap < 60, size + " gap " + seen.gap);
    assert.equal(seen.shown, hours, size + " hours");
    assert.equal(seen.named, hours, size + " caption");
    // The same when Home is opened from a page that has tabs above it: the
    // schedule is measured by the room that is left after they are gone.
    await p.locator('[data-page="archive"]:visible').first().click();
    await p.setViewportSize({ width, height: height - 20 });
    await p.locator('[data-page="home"]:visible').first().click();
    const under = await p.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      return box(".calendar").bottom - box("#timeline-window").bottom;
    });
    assert.ok(under < 60, size + " empty band of " + under);
    assert.deepEqual(errors, []);
    await c.close();
  }
  console.log("pointer drag: ok");
} finally {
  await b.close();
}

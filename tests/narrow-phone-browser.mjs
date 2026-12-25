import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// A 360 px phone whose system font is wider than usual (Huawei, Honor and others):
// events that overlap keep readable names and no button loses its words.
const out = process.env.PROJECT_QA_DIR || ".artifacts/narrow-phone-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];

async function open(width, height, touch) {
  const context = await browser.newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  if (touch)
    await page.addStyleTag({
      content: "#life-os-workspace * { letter-spacing: 0.35px !important; }",
    });
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      now = new Date(),
      date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
        .map((part) => String(part).padStart(2, "0"))
        .join("-"),
      event = (id, title, start, end, day = date) => ({
        id,
        title,
        date: day,
        start,
        end,
        tone: "sky",
        context: "Личное",
        done: false,
      });
    snapshot.data.languageMode = "ru";
    snapshot.data.activePage = "home";
    snapshot.data.selectedDate = date;
    snapshot.data.events = [
      event(9001, "Созвон с командой", "10:00", "10:45"),
      event(9002, "Встреча с заказчиком", "10:15", "11:30"),
      event(9003, "Стоматолог", "10:30", "11:00"),
      event(9004, "Забрать посылку", "10:30", "11:15"),
      event(9005, "Обед с друзьями", "13:00", "14:00"),
      event(9006, "Звонок маме", "13:30", "14:00"),
      event(9007, "Прогулка", "18:00", "19:00"),
    ];
    snapshot.data.nextId = 9100;
    window.testRuntime.applyRemote(snapshot);
  });
  await page.locator('[data-page="home"]:visible').first().click();
  await page.locator('#events [data-event-id="9001"]').waitFor();
  return page;
}

const lanes = (page) =>
  page.evaluate(() => {
    const host = document.querySelector("#events").getBoundingClientRect();
    const read = (node) => {
      const box = node.getBoundingClientRect(),
        name = node.querySelector(".event-name");
      return {
        id: node.dataset.eventId || "more",
        text: (name || node).textContent,
        left: box.left - host.left,
        right: box.right - host.left,
        name: name ? name.getBoundingClientRect().width : 0,
        lines: name ? Math.round(name.getBoundingClientRect().height / 16) : 0,
        cut: name ? name.scrollWidth > name.clientWidth + 1 : false,
      };
    };
    return {
      width: host.width,
      events: Object.fromEntries(
        [...document.querySelectorAll("#events .event")]
          .map(read)
          .map((event) => [event.id, event]),
      ),
    };
  });

try {
  const phone = await open(360, 752, true);
  const { width, events } = await lanes(phone);
  // Four at once: two with their names and one button for the rest.
  assert.deepEqual(
    Object.keys(events).sort(),
    ["9001", "9002", "9005", "9006", "9007", "more"],
    JSON.stringify(events),
  );
  assert.equal(events.more.text, "+2");
  assert.ok(events.more.right - events.more.left >= 43);
  for (const id of ["9001", "9002"]) {
    assert.ok(events[id].name >= 48, JSON.stringify(events[id]));
    assert.equal(events[id].lines, 2);
    assert.equal(events[id].cut, false);
  }
  for (const id of ["9005", "9006"])
    assert.ok(events[id].name >= 48, JSON.stringify(events[id]));
  const row = [events["9001"], events["9002"], events.more];
  row.forEach((event, index) => {
    assert.ok(event.left >= -0.5 && event.right <= width + 0.5);
    if (index) assert.ok(event.left - row[index - 1].right >= 2);
  });
  // Alone in its line an event keeps the time next to the name.
  assert.ok(
    await phone.locator('[data-event-id="9007"] .event-time').isVisible(),
  );
  await phone.screenshot({ path: out + "/schedule.png" });
  await phone.locator("#events .event-cluster").click();
  assert.equal(await phone.locator("#overlap-list .overlap-item").count(), 2);
  await phone.keyboard.press("Escape");

  // A fling to the start of a day runs some minutes past midnight. The window
  // still shows that day, so its date stays. Further up it is the day before.
  const shown = async () => {
    await phone.waitForTimeout(80);
    return phone.evaluate(() => [
      document.querySelector("#calendar-date").value,
      document.querySelector("#range-caption").textContent,
    ]);
  };
  const scrollTo = async (hours) => {
    await phone.evaluate((hours) => {
      const hour = document.querySelector("#timeline .hour");
      document.querySelector("#timeline-window").scrollTop =
        (24 + hours) * hour.getBoundingClientRect().height;
    }, hours);
    return shown();
  };
  const [today] = await shown(),
    dayBefore = new Date(today + "T12:00:00");
  dayBefore.setDate(dayBefore.getDate() - 1);
  const yesterday = dayBefore.toLocaleDateString("en-CA");
  assert.deepEqual(await scrollTo(0.5), [today, "00:30–06:30"]);
  assert.deepEqual(await scrollTo(-0.25), [today, "23:45–05:45"]);
  const further = await scrollTo(-2);
  assert.equal(further[0], yesterday);
  assert.match(further[1], /^22:00–04:00\s· /u);
  assert.deepEqual(await scrollTo(23.5), [today, "23:30–05:30"]);
  // The keys of the time strip pass midnight too, and End shows the evening.
  const strip = phone.locator("#window-range");
  await strip.press("End");
  assert.match((await shown())[1], /^18:00–00:00/);
  await strip.press("Home");
  assert.deepEqual(await shown(), [today, "00:00–06:00"]);
  for (let step = 0; step < 12; step++) await strip.press("ArrowUp");
  assert.equal((await shown())[0], yesterday);
  await phone.locator(".calendar-now").click();
  assert.equal((await shown())[0], today);

  // What was just saved is in sight, also when the day opens at other hours.
  const dayAfter = new Date(today + "T12:00:00");
  dayAfter.setDate(dayAfter.getDate() + 1);
  const tomorrow = dayAfter.toLocaleDateString("en-CA");
  const choose = (values) =>
    phone.evaluate((values) => {
      for (const [id, value] of Object.entries(values)) {
        const field = document.getElementById(id);
        field.value = value;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }, values);
  const add = async (title, time) => {
    await phone.locator("#home-add").click();
    await phone.locator("#home-add-menu button", { hasText: "Задача" }).click();
    await phone.locator("#capture-text").fill(title);
    await choose({ "capture-date": tomorrow, "capture-time": time });
    assert.match(
      await phone.locator("#capture-form .save-destination").textContent(),
      /^Сохранить в: Расписание · Задачи без проекта · /,
    );
    await phone.locator('#capture-form button[type="submit"]').click();
  };
  const inSight = (title) =>
    phone.evaluate((title) => {
      const view = document
          .querySelector("#timeline-window")
          .getBoundingClientRect(),
        block = [...document.querySelectorAll("#events [data-event-id]")]
          .find((item) => item.textContent.includes(title))
          .getBoundingClientRect();
      return block.top >= view.top && block.bottom <= view.bottom;
    }, title);
  await add("Завтрак", "09:00");
  assert.deepEqual(await shown(), [tomorrow, "08:00–14:00"]);
  await add("Кино", "20:30");
  assert.equal((await shown())[0], tomorrow);
  assert.equal(await inSight("Кино"), true, "a new task in the evening");
  await phone.locator("#events [data-event-id]", { hasText: "Кино" }).click();
  await choose({ "event-start": "05:00", "event-end": "06:00" });
  await phone.locator('#event-form button[type="submit"]').click();
  assert.deepEqual(await shown(), [tomorrow, "04:00–10:00"]);
  assert.equal(await inSight("Кино"), true, "moved to the early morning");
  await phone.locator(".calendar-now").click();

  // Words stay inside their buttons, the date row and the project tools
  // do not leave one button alone in a line.
  const tight = (page, selector) =>
    page.locator(selector).evaluateAll((buttons) =>
      buttons
        .filter((button) => button.getClientRects().length)
        .map((button) => {
          const range = document.createRange();
          range.selectNodeContents(button);
          const text = range.getBoundingClientRect(),
            box = button.getBoundingClientRect();
          return {
            text: button.textContent.trim(),
            top: Math.round(box.top + box.height / 2),
            space: Math.min(text.left - box.left, box.right - text.right),
          };
        }),
    );
  await phone.locator('[data-page="life"]:visible').first().click();
  await phone.locator('[data-life-tab="training"]:visible').first().click();
  const actions = await tight(phone, ".training-toolbar button");
  assert.equal(actions.length, 3);
  assert.ok(
    actions.every((button) => button.space >= 6),
    JSON.stringify(actions),
  );
  assert.equal(new Set(actions.map((button) => button.top)).size, 1);
  const days = await tight(phone, ".training-day-navigation button");
  assert.equal(
    new Set(days.map((button) => button.top)).size,
    1,
    JSON.stringify(days),
  );
  await phone.screenshot({ path: out + "/training.png" });
  await phone.locator('[data-page="projects"]:visible').first().click();
  await phone.locator("#project-task-search").waitFor();
  const middle = (selector) =>
    phone.locator(selector).evaluate((node) => {
      const box = node.getBoundingClientRect();
      return Math.round(box.top + box.height / 2);
    });
  assert.ok(
    Math.abs(
      (await middle(".project-search-field")) -
        (await middle("#project-workflow-open")),
    ) <= 1,
  );
  assert.ok(
    Math.abs(
      (await middle(".experience-project-tools .experience-chips")) -
        (await middle("#project-task-add")),
    ) <= 1,
  );
  assert.equal(
    await phone.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
    0,
  );
  await phone.screenshot({ path: out + "/projects.png" });

  // A computer still shows two events and the button in three equal columns, and
  // a window made as narrow as a phone is laid out again at once.
  const desktop = await open(1280, 800, false);
  const wide = await lanes(desktop);
  const third = wide.width / 3;
  assert.equal(wide.events.more.text, "+2");
  assert.ok(Math.abs(wide.events.more.left - 2 * third) < 1);
  assert.ok(Math.abs(wide.events["9002"].left - third) < 1);
  await desktop.setViewportSize({ width: 560, height: 800 });
  await desktop.waitForFunction(() => {
    const more = document.querySelector("#events .event-cluster");
    return more && Math.round(more.getBoundingClientRect().width) === 44;
  });
  assert.deepEqual(errors, []);
  console.log("Narrow phone layout passed");
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// Unfinished tasks of earlier days: the daily offer, moving, undo, languages.
const out = process.env.PROJECT_QA_DIR || ".artifacts/overdue-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];

async function open(viewport, language = "ru") {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  const days = await page.evaluate((lang) => {
    const day = (offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString("en-CA");
    };
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      base = { context: "Личное", done: false, description: "", duration: 30 };
    const repeat = { frequency: "daily", until: day(5), mode: "calendar" };
    data.languageMode = lang;
    data.activePage = "home";
    data.tasks = [
      { ...base, id: 901, title: "Вчерашняя", date: day(-1) },
      { ...base, id: 902, title: "Старая без даты", createdDate: day(-20) },
      { ...base, id: 903, title: "Сделанная", date: day(-1), done: true },
      { ...base, id: 904, title: "Сегодняшняя", date: day(0) },
      ...[-1, 0].map((offset, index) => ({
        ...base,
        id: 905 + index,
        title: "Повтор",
        date: day(offset),
        repeat,
        seriesId: 77,
        repeatKey: "series",
      })),
    ];
    data.events = [
      ["Позвонить", -1, {}],
      ["Давняя встреча", -30, {}],
      ["Из календаря", -1, { source: { provider: "google", id: "1" } }],
      ["Тренировка", -1, { workoutId: 5 }],
    ].map(([title, offset, extra], index) => ({
      ...base,
      id: 920 + index,
      title,
      date: day(offset),
      start: "15:00",
      end: "15:30",
      tone: "sun",
      ...extra,
    }));
    data.nextId = 1000;
    window.testRuntime.applyRemote(snapshot);
    return { yesterday: day(-1), today: day(0), tomorrow: day(1) };
  }, language);
  return { page, days };
}
const dialog = (page) => page.locator("#overdue-dialog");
const dates = (page) =>
  page.evaluate(() => {
    const { tasks, events } = window.testRuntime.snapshot().data;
    return Object.fromEntries(
      [...tasks, ...events].map((item) => [item.id, item.date || ""]),
    );
  });

try {
  const { page, days } = await open({ width: 1280, height: 900 });
  assert.equal(await dialog(page).isVisible(), false, "no offer before enable");
  assert.equal(
    await page.locator("#overdue-open").innerText(),
    "Не сделано раньше · 3",
  );
  assert.equal(
    await page.evaluate(() => window.testRuntime.enableOverdueOffer()),
    true,
  );
  assert.equal(await dialog(page).isVisible(), true);
  // Repeats with a next occurrence, workouts, imported and old meetings stay.
  assert.deepEqual(await page.locator(".overdue-name").allInnerTexts(), [
    "Вчерашняя",
    "Позвонить",
    "Старая без даты",
  ]);
  await page.screenshot({ path: out + "/offer-desktop.png" });

  // "Not now" changes nothing and is not repeated on the same day.
  const before = await dates(page);
  await page.getByRole("button", { name: "Не сейчас" }).click();
  assert.deepEqual(await dates(page), before);
  await page.locator('[data-page="life"]:visible').first().click();
  await page.locator('[data-page="home"]:visible').first().click();
  assert.equal(await dialog(page).isVisible(), false);
  // The next day it asks again.
  await page.evaluate(() =>
    localStorage.setItem("orvim-overdue-offered", "2000-01-01"),
  );
  // The app may open on any page, so the offer does not wait for the home page.
  await page.locator('[data-page="life"]:visible').first().click();
  assert.equal(await dialog(page).isVisible(), true, "offered on any page");
  await page.getByRole("button", { name: "Не сейчас" }).click();
  await page.locator('[data-page="home"]:visible').first().click();
  await page.locator("#overdue-open").click();

  // Only the ticked rows move; time is kept and undo restores the dates.
  await page.locator(".overdue-choice input").nth(1).uncheck();
  await page.getByRole("button", { name: "На сегодня · 2" }).click();
  let now = await dates(page);
  assert.deepEqual(
    [now[901], now[902], now[920], now[905]],
    [days.today, days.today, days.yesterday, days.yesterday],
  );
  assert.equal(
    await page.locator("#overdue-open").innerText(),
    "Не сделано раньше · 1",
  );
  await page.getByRole("button", { name: "Отменить" }).click();
  assert.deepEqual(await dates(page), before);

  // Done from the window, then the rest goes to tomorrow.
  await page.locator("#overdue-open").click();
  await page.getByRole("button", { name: "Сделано: Вчерашняя" }).click();
  assert.equal(await page.locator(".overdue-row").count(), 2);
  // "Done" can be undone while the window is still open.
  await page.getByRole("button", { name: "Отменить" }).click();
  assert.equal(await page.locator(".overdue-row").count(), 3);
  assert.deepEqual(await dates(page), before);
  await page.getByRole("button", { name: "Сделано: Вчерашняя" }).click();
  // A widget or another device finishes a task behind the open window.
  await page.evaluate(() =>
    window.testRuntime.importWidgetCommands([
      {
        key: "widget-overdue",
        action: "complete",
        kind: "task",
        id: 902,
        done: true,
        at: Date.now(),
      },
    ]),
  );
  assert.deepEqual(await page.locator(".overdue-name").allInnerTexts(), [
    "Позвонить",
  ]);
  await page.evaluate(() =>
    window.testRuntime.importWidgetCommands([
      {
        key: "widget-overdue-back",
        action: "complete",
        kind: "task",
        id: 902,
        done: false,
        at: Date.now(),
      },
    ]),
  );
  assert.equal(await page.locator(".overdue-row").count(), 2);
  await page.getByRole("button", { name: "На завтра" }).click();
  now = await dates(page);
  assert.deepEqual(
    [now[901], now[902], now[920]],
    [days.yesterday, days.tomorrow, days.tomorrow],
  );
  assert.equal(await page.locator("#overdue-open").isVisible(), false);
  assert.equal(
    await page.evaluate(
      () =>
        window.testRuntime.snapshot().data.events.find((row) => row.id === 920)
          .start,
    ),
    "15:00",
  );
  await page.close();

  // The app stays open overnight: the new day brings the offer by itself.
  const night = await open({ width: 1280, height: 900 });
  await night.page.evaluate(() => window.testRuntime.enableOverdueOffer());
  await night.page.getByRole("button", { name: "На сегодня · 3" }).click();
  await night.page.clock.setFixedTime(new Date(night.days.tomorrow + "T09:00"));
  await night.page.evaluate(() =>
    window.dispatchEvent(new Event("life-os:resume")),
  );
  assert.equal(await dialog(night.page).isVisible(), true, "next morning");
  assert.ok(
    (await night.page.locator(".overdue-name").allInnerTexts()).includes(
      "Сегодняшняя",
    ),
  );
  await night.page.getByRole("button", { name: "Не сейчас" }).click();
  await night.page.locator('[data-home-view="thoughts"]').click();
  assert.equal(
    await night.page.locator("#overdue-open").isVisible(),
    false,
    "the line belongs to the task list",
  );
  await night.page.close();

  const phone = await open({ width: 390, height: 844 }, "en");
  await phone.page.evaluate(() => window.testRuntime.enableOverdueOffer());
  await phone.page.waitForTimeout(200);
  const text = await phone.page
    .locator("#overdue-dialog .dialog")
    .evaluate((node) => {
      const copy = node.cloneNode(true);
      copy.querySelectorAll("[data-user-content]").forEach((n) => n.remove());
      return copy.textContent;
    });
  assert.match(text, /Unfinished tasks/);
  assert.doesNotMatch(text, /[а-яё]/i, "English window");
  assert.ok(
    await phone.page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  const buttons = phone.page.locator("#overdue-dialog .dialog-actions .button");
  for (let i = 0; i < 3; i++) {
    const box = await buttons.nth(i).boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, "button fits");
  }
  await phone.page.screenshot({ path: out + "/offer-phone-en.png" });
  await phone.page.close();
  assert.deepEqual(errors, []);
  console.log("overdue-browser: ok");
} finally {
  await browser.close();
}

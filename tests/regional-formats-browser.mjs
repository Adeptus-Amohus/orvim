import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// English shows a 12-hour clock, weeks from Sunday and pounds; Russian keeps its
// own habits; the settings are stronger than the language; records never change.
const out = process.env.PROJECT_QA_DIR || ".artifacts/regional-formats-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [],
  { equal, deepEqual, match } = assert,
  day = "2026-12-24";

async function open(width, height, languageMode, uiPreferences = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(day + "T21:12:00") });
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate(
    ([day, languageMode, uiPreferences]) => {
      const snapshot = JSON.parse(
          JSON.stringify(window.testRuntime.snapshot()),
        ),
        event = (id, title, start, end) => ({
          id,
          title,
          date: day,
          start,
          end,
          tone: "sun",
          context: "Личное",
          done: false,
        });
      Object.assign(snapshot.data, {
        languageMode,
        activePage: "home",
        selectedDate: day,
        nextId: 900,
        events: [
          event(1, "Dentist", "18:00", "18:50"),
          event(2, "Dinner", "20:00", "21:30"),
        ],
        lifePreferences: { ...snapshot.data.lifePreferences, weight: true },
        weightLogs: [
          { id: 20, date: "2026-12-10", kg: 70.30682 },
          { id: 21, date: "2026-12-22", kg: 69.4 },
        ],
        exercises: [
          { id: 30, exerciseKey: "squat", name: "Squat", unit: "кг" },
          { id: 31, exerciseKey: "pull", name: "Pull-up", unit: "раз" },
        ],
        workouts: [
          {
            id: 41,
            trainingKey: "w1",
            date: day,
            time: "18:00",
            duration: 50,
            name: "Strength",
            done: false,
            entries: [
              {
                exerciseKey: "squat",
                name: "Squat",
                unit: "кг",
                plannedValue: 50,
                value: null,
                sets: 1,
              },
            ],
          },
        ],
        trainingGoals: [
          {
            id: 42,
            goalKey: "g1",
            name: "Stronger",
            kind: "result",
            calculation: "latest",
            exerciseKey: "squat",
            focus: "Squat",
            unit: "кг",
            baseline: 40,
            current: 40,
            target: 70.30682,
            from: "2026-12-01",
            until: "",
            history: [],
          },
        ],
      });
      Object.assign(snapshot.data.uiPreferences, uiPreferences);
      window.testRuntime.applyRemote(snapshot);
    },
    [day, languageMode, uiPreferences],
  );
  await go(page, "home");
  await page.locator('#events [data-event-id="1"]').waitFor();
  return page;
}
const go = (page, name) =>
  page.locator(`[data-page="${name}"]:visible`).first().click();
async function tab(page, name) {
  await go(page, "life");
  await page.locator(`[data-life-tab="${name}"]:visible`).first().click();
}
const data = (page) => page.evaluate(() => window.testRuntime.snapshot().data);
const text = async (locator) =>
  (await locator.first().textContent()).replaceAll("\u00a0", " ").trim();
const shot = (page, name) =>
  page.screenshot({ path: `${out}/${name}.png`, animations: "disabled" });
/** Neither the clock nor an hour may be cut or leave its place. */
const fits = async (page) =>
  equal(
    await page.evaluate(
      () =>
        [
          ...document.querySelectorAll("#local-time,#hours .hour,.event-time"),
        ].filter(
          (node) =>
            node.scrollWidth > node.clientWidth + 1 &&
            getComputedStyle(node).display !== "inline",
        ).length,
    ),
    0,
    "a time is cut",
  );
async function pickTime(page, trigger, hour, minute, half) {
  await trigger.click();
  const fields = page.locator(".rounded-time-fields input");
  await fields.nth(0).fill(hour);
  await fields.nth(1).fill(minute);
  if (half)
    await page
      .locator(".rounded-time-halves button", { hasText: half })
      .click();
  await page.locator(".rounded-picker-actions .button-primary").click();
}

async function english(width, height, name) {
  const page = await open(width, height, "en");
  equal(await text(page.locator("#local-time")), "9:12 PM");
  equal(await page.locator("#local-time").getAttribute("datetime"), "21:12");
  equal(
    await text(page.locator('[data-event-id="1"] .event-time')),
    "6–6:50 PM",
  );
  const hours = (await page.locator("#hours .hour").allTextContents()).map(
    (value) => value.replaceAll("\u00a0", " "),
  );
  assert.ok(
    hours.some((value) => value === "6 PM"),
    hours.join("|"),
  );
  await fits(page);
  // The widest time on the narrowest phone keeps clear of the sleep button.
  await page.clock.setSystemTime(new Date(day + "T22:48:00"));
  await page.clock.runFor(61000);
  match(await text(page.locator("#local-time")), /^10:4\d PM$/);
  const box = (id) => page.locator(id).boundingBox();
  for (const narrow of width === 360 ? [360, 320] : [width]) {
    await page.setViewportSize({ width: narrow, height });
    const clock = await box("#local-time"),
      sleep = await box("#home-sleep-prompt"),
      place = await box(".time-card");
    await shot(page, name + "-wide-time-" + narrow);
    assert.ok(clock.x >= place.x + 4, "the clock leaves its card");
    assert.ok(clock.x + clock.width <= sleep.x + 1, "the clock is covered");
    assert.ok(sleep.x + sleep.width <= place.x + place.width - 4, "no room");
  }
  await page.setViewportSize({ width, height });
  await page.clock.setSystemTime(new Date(day + "T21:12:00"));
  await page.clock.runFor(61000);
  await shot(page, name + "-home");

  // The window of an event speaks 12 hours and stores 24.
  await page.locator('[data-event-id="1"] .event-open').click();
  const start = page.locator('[data-control-for="event-start"]');
  equal(await text(start), "6:00 PM");
  await start.click();
  equal(
    await page.locator(".rounded-time-fields input").first().inputValue(),
    "6",
  );
  await shot(page, name + "-time-picker");
  await page.keyboard.press("Escape");
  await pickTime(page, start, "12", "05", "AM");
  equal(await page.locator("#event-start").inputValue(), "00:05");
  await pickTime(page, start, "12", "05", "PM");
  equal(await page.locator("#event-start").inputValue(), "12:05");
  // Someone used to 24 hours is understood too.
  await pickTime(page, start, "17", "45");
  equal(await page.locator("#event-start").inputValue(), "17:45");
  await page.locator('[data-control-for="event-date"]').click();
  equal(await text(page.locator(".rounded-weekday")), "Sun");
  await shot(page, name + "-date-picker");
  await page.keyboard.press("Escape");
  await page.locator('#event-form button[type="submit"]').click();
  equal((await data(page)).events.find((row) => row.id === 1).start, "17:45");

  await page.locator("#month-toggle").click();
  equal(await text(page.locator(".month-weekdays")), "SunMonTueWedThuFriSat");
  equal(await text(page.locator(".month-day")), "29");
  await shot(page, name + "-month");
  await page.locator("#week-toggle").click();
  equal(await text(page.locator(".week-day-date")), "20");

  await tab(page, "training");
  await page.locator(".training-workout-row:visible").first().waitFor();
  await shot(page, name + "-training");
  match(
    await text(page.locator("#life-training-view,#life-screen")),
    /6:00 PM/,
  );
  await page.locator(".training-workout-row details > summary").first().click();
  match(
    await text(page.locator(".training-inline-name")),
    /Squat.*Plan: 110\.2 lb/,
  );
  // One word of a name never breaks, with a mouse as well as with a finger.
  assert.ok((await box(".training-inline-name")).width > 90, "a squeezed name");
  // 155 lb come back as 155 lb, and are kept as kilograms.
  await page.locator(".training-inline-value").first().fill("155");
  await page.locator(".training-inline-value").first().blur();
  const entry = async () => (await data(page)).workouts[0].entries[0];
  equal((await entry()).value, 70.30682);
  equal((await entry()).unit, "кг");
  equal(
    await page.locator(".training-inline-value").first().inputValue(),
    "155",
  );
  await shot(page, name + "-weights");

  await tab(page, "food");
  const card = page.locator("#nutrition-weight");
  match(await text(card), /^Weight · 153 lb/);
  await card.click();
  const dialog = page.locator("#body-weight-dialog");
  // Windows are translated right before the next frame is painted.
  await dialog.filter({ hasText: /over this period/ }).waitFor();
  match(await text(dialog), /153 lb.*−2 lb over this period/s);
  match(await text(dialog), /Lowest 153 lb · highest 155 lb/);
  match(await text(dialog), /Weight, lb/);
  equal(/[а-яё]/i.test(await text(dialog)), false, await text(dialog));
  await shot(page, name + "-body-weight");
  // Correcting the day alone leaves the weight exactly as it was.
  await dialog
    .locator(".life-tracking-row button", { hasText: "153" })
    .first()
    .click();
  equal(await page.locator("#body-weight-kg").inputValue(), "153");
  await dialog.locator('button[type="submit"]').click();
  equal((await data(page)).weightLogs[1].kg, 69.4);
  await page.locator("#body-weight-kg").fill("152.4");
  await dialog.locator('button[type="submit"]').click();
  equal((await data(page)).weightLogs[2].kg, 69.12748);
  await page.close();
}

async function settings() {
  const page = await open(1280, 900, "en");
  const choose = (id, value) =>
    page.locator("#" + id).evaluate((node, value) => {
      node.value = value;
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
  await page.locator('[data-open="settings-dialog"]:visible').first().click();
  await page.locator("#settings-tab-appearance").click();
  await page
    .locator('[data-control-for="weight-unit-select"]')
    .scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
  equal(
    await text(page.locator('[data-control-for="clock-format-select"]')),
    "By language · 9:30 PM",
  );
  equal(
    await text(page.locator('[data-control-for="week-start-select"]')),
    "By language · Sunday",
  );
  await shot(page, "settings-en");
  // Europe in English: 24 hours, Monday, kilograms.
  await choose("clock-format-select", "24");
  await choose("week-start-select", "monday");
  await choose("weight-unit-select", "kg");
  const kept = (await data(page)).uiPreferences;
  deepEqual(
    [kept.clockFormat, kept.weekStart, kept.weightUnit],
    ["24", "monday", "kg"],
  );
  equal(await text(page.locator("#local-time")), "21:12");
  // Back to the language: nothing is left behind.
  await choose("clock-format-select", "");
  equal("clockFormat" in (await data(page)).uiPreferences, false);
  equal(await text(page.locator("#local-time")), "9:12 PM");
  await choose("language-select", "ru");
  equal(await text(page.locator("#local-time")), "21:12");
  await page.waitForTimeout(100);
  equal(
    await text(page.locator('[data-control-for="clock-format-select"]')),
    "По языку · 21:30",
  );
  await shot(page, "settings-ru");
  await page.close();
}

async function russian() {
  const page = await open(360, 780, "ru");
  equal(await text(page.locator("#local-time")), "21:12");
  equal(
    await text(page.locator('[data-event-id="1"] .event-time')),
    "18:00–18:50",
  );
  await shot(page, "ru-home");
  await page.locator("#month-toggle").click();
  equal(await text(page.locator(".month-weekdays")), "ПнВтСрЧтПтСбВс");
  equal(await text(page.locator(".month-day")), "30");
  await tab(page, "food");
  match(await text(page.locator("#nutrition-weight")), /69,4 кг/);
  await page.locator("#nutrition-weight").click();
  // Entered in pounds elsewhere, still a readable weight here.
  match(await text(page.locator("#body-weight-dialog")), /70,3 кг/);
  await page.close();
}

try {
  await Promise.all([
    english(360, 780, "en-phone"),
    english(1440, 900, "en-pc"),
    settings(),
    russian(),
  ]);
  deepEqual(errors, []);
  console.log("regional formats: ok");
} finally {
  await browser.close();
}

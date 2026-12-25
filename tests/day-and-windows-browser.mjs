// What happens around an entry being written: midnight with a cursor in a
// field or a window open, forms that follow the open day, windows that lead
// back to where they were opened.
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
const day = (offset) => {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString("en-CA");
};
async function open(evening = true) {
  const p = await browser.newPage({ viewport: { width: 1280, height: 800 } }),
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (error) => errors.push(error.message));
  if (evening) await p.clock.install({ time: new Date(day(0) + "T23:50:00") });
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  return {
    p,
    errors,
    data: () => p.evaluate(() => window.testRuntime.snapshot().data),
    nav: async (name) => {
      await p.locator(`[data-page="${name}"]:visible`).first().click();
    },
    set: (selector, value) =>
      p.locator(selector).evaluate((node, value) => {
        node.value = value;
        node.dispatchEvent(new Event("input", { bubbles: true }));
        node.dispatchEvent(new Event("change", { bubbles: true }));
      }, value),
    shown: () => p.locator("#calendar-date").inputValue(),
    // Past midnight; timers of the page run on the way.
    midnight: () => p.clock.runFor(12 * 60000),
  };
}
try {
  {
    // A cursor left in an empty field does not hold yesterday on the screen.
    const { p, errors, nav, shown, midnight } = await open();
    await nav("home");
    equal(await shown(), day(0));
    await p.evaluate(() => {
      const field = [...document.querySelectorAll("form input")].find(
        (node) =>
          node.checkVisibility() &&
          ["text", "search", "number"].includes(node.type) &&
          !node.value,
      );
      field?.focus();
      window.testField = Boolean(field);
    });
    await midnight();
    equal(await shown(), day(1), "the new day came");
    assert.deepEqual(errors, []);
    await p.close();
  }
  {
    // A window with an entry keeps its day; it changes as soon as it closes.
    const { p, errors, nav, shown, midnight, data } = await open();
    await nav("home");
    await p.locator("#home-add").click();
    await p.locator("#task-add").click();
    await p.fill("#capture-text", "Написано до полуночи");
    await midnight();
    equal(await shown(), day(0), "nothing moves under an open window");
    await p.locator('#capture-form button[type="submit"]').click();
    await p.clock.runFor(1000);
    equal(
      (await data()).tasks.find((item) => item.title === "Написано до полуночи")
        .date,
      day(0),
      "the task got the day it was written for",
    );
    equal(await shown(), day(1), "and then the day changed");
    assert.deepEqual(errors, []);
    await p.close();
  }
  {
    // Sleep: hours of one night never move under the date of another.
    const { p, errors, nav, set, midnight, data } = await open();
    await p.evaluate(
      ([first, second]) => {
        const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
        next.data.sleepLogs = [
          { date: first, hours: 6.5, quality: 3, note: "" },
          { date: second, hours: 8, quality: 5, note: "" },
        ];
        window.testRuntime.applyRemote(next);
      },
      [day(-1), day(0)],
    );
    await nav("life");
    await p.locator('[data-life-tab="sleep"]:visible').first().click();
    equal(await p.locator("#sleep-hours").inputValue(), "8");
    await midnight();
    equal(
      [
        await p.locator("#sleep-date").inputValue(),
        await p.locator("#sleep-hours").inputValue(),
      ],
      [day(1), ""],
      "an empty form for the new night",
    );
    // Deleting the night that is open in the form empties the form.
    await set("#sleep-date", day(-1));
    equal(await p.locator("#sleep-hours").inputValue(), "6.5");
    await p
      .locator("#life-screen summary:visible", { hasText: "Записи месяца" })
      .click();
    await p
      .locator("#life-screen")
      .getByRole("button", { name: "Удалить" })
      .last()
      .click();
    equal(
      [
        await p.locator("#sleep-date").inputValue(),
        await p.locator("#sleep-hours").inputValue(),
      ],
      [day(-1), ""],
      "the form no longer tells about the deleted night",
    );
    equal((await data()).sleepLogs.length, 1);
    assert.deepEqual(errors, []);
    await p.close();
  }
  {
    // Food: the form follows the open day, decimals are written the same way.
    const { p, errors, nav, set } = await open(false);
    await p.evaluate(
      ([today, before]) => {
        const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
        next.data.foodLogs = [today, before].map((date, index) => ({
          id: 900 + index,
          date,
          at: Date.parse(date + "T12:00:00"),
          name: "Каша " + index,
          calories: 180.5,
          protein: 5.5,
          fat: 2,
          carbs: 30,
        }));
        window.testRuntime.applyRemote(next);
      },
      [day(0), day(-1)],
    );
    await nav("life");
    await p.locator('[data-life-tab="food"]:visible').first().click();
    equal(await p.locator("#food-date").inputValue(), day(0));
    equal(
      /180\.5/.test(await p.locator("#life-screen").innerText()),
      false,
      "a comma in Russian decimals",
    );
    await set("#food-day", day(-1));
    equal(
      await p.locator("#food-date").inputValue(),
      day(-1),
      "an entry added on another day belongs to that day",
    );
    // A date chosen by hand is not taken back by a redraw of the same day.
    await set("#food-date", day(0));
    await p.evaluate(() =>
      window.testRuntime.applyRemote(window.testRuntime.snapshot()),
    );
    equal(await p.locator("#food-date").inputValue(), day(0));
    assert.deepEqual(errors, []);
    await p.close();
  }
  {
    // A window opened from the settings returns to them; scrolling starts over.
    const { p, errors, nav, data } = await open(false);
    await nav("home");
    await p.locator(".settings-link").first().click();
    await p.locator("#settings-tab-data").click();
    const dialog = p.locator("#settings-dialog .dialog");
    await dialog.evaluate((node) => node.scrollTo(0, 200));
    const at = await dialog.evaluate((node) => node.scrollTop);
    const inner = p
      .locator("#settings-dialog [data-settings-connection]:visible")
      .first();
    if (!(await inner.count())) {
      for (const tab of await p
        .locator('#settings-dialog [role="tab"]:visible')
        .all()) {
        await tab.click();
        if (await inner.count()) break;
      }
    }
    await inner.click();
    equal(await p.locator("#settings-dialog").isVisible(), false);
    const child = p.locator(".overlay:visible").last();
    await child.locator(".close:visible").first().click();
    equal(
      await p.locator("#settings-dialog").isVisible(),
      true,
      "closing the inner window leads back to the settings",
    );
    await p.locator("#settings-dialog .close").click();
    equal(await p.locator(".overlay:visible").count(), 0, "and then away");
    await p.locator(".settings-link").first().click();
    equal(await dialog.evaluate((node) => node.scrollTop), 0, "at the top");
    assert.ok(at >= 0);
    await p.locator("#settings-dialog .close").click();

    // A check-in can be deleted, and the deletion can be undone.
    await p.evaluate(() => {
      const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
      next.data.checkins = [
        // Of this very hour, or a new one would be asked for.
        { at: Date.now(), energy: 4, mood: 4, stress: 2 },
      ];
      window.testRuntime.applyRemote(next);
    });
    await nav("life");
    await p.locator("#life-checkin-open").click();
    await p.locator("#life-day-detail .life-checkin-entry").first().click();
    await p
      .locator("#state-form")
      .getByRole("button", { name: "Удалить" })
      .click();
    equal((await data()).checkins.length, 0);
    await p.locator(".global-notice:visible button").first().click();
    equal((await data()).checkins.length, 1, "and comes back");
    assert.deepEqual(errors, []);
    await p.close();
  }
  {
    // The strip of days glides to the chosen day. On a busy phone it stands
    // still for a moment half-way: that day was not chosen by anybody.
    const { p, errors, nav, set } = await open(false);
    await nav("life");
    await p.locator('[data-life-tab="training"]:visible').first().click();
    for (const offset of [12, -9]) {
      await set("#training-plan-date", day(offset));
      const seen = await p.evaluate(async () => {
        const days = new Set();
        for (let step = 0; step < 9; step++) {
          for (const end = performance.now() + 170; performance.now() < end;);
          await new Promise((done) => setTimeout(done, step % 2 ? 0 : 20));
          days.add(document.querySelector("#training-plan-date").value);
        }
        return [...days];
      });
      equal(seen, [day(offset)], "the day stays the chosen one");
      equal(await p.locator("#steps-date").inputValue(), day(offset));
    }
    // A turn of the wheel still chooses the day under the middle.
    await p.waitForTimeout(700);
    await p.locator(".training-days:visible").first().hover();
    await p.mouse.wheel(0, 260);
    await p.waitForFunction(
      (before) => document.querySelector("#training-plan-date").value > before,
      day(-9),
    );
    checks++;
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

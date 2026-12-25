import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// Windows with fields: buttons always in view, a new start keeps the length of
// an event, a filled form does not open the phone keyboard by itself.
const out = process.env.PROJECT_QA_DIR || ".artifacts/window-forms-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];

async function open(viewport, { touch = false, language = "ru" } = {}) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate((lang) => {
    const day = (offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString("en-CA");
    };
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      base = { context: "Личное", done: false, description: "", duration: 45 };
    data.languageMode = lang;
    data.activePage = "home";
    data.tasks = Array.from({ length: 30 }, (_, index) => ({
      ...base,
      id: 700 + index,
      title: "Дело " + (index + 1),
      date: day(-1),
    }));
    data.events = [
      {
        ...base,
        id: 900,
        title: "Созвон",
        date: day(0),
        start: "10:00",
        end: "10:45",
        tone: "sun",
      },
    ];
    data.nextId = 1000;
    window.testRuntime.applyRemote(snapshot);
  }, language);
  return page;
}
/** The menu of the settings and the search field stay in place while the window
    around them gets taller and shorter. */
async function staysInPlace(page) {
  const top = async (part) =>
    Math.round((await page.locator(part).boundingBox()).y);
  await page.locator('[aria-label="Настройки"]:visible').first().click();
  const menu = [];
  for (const tab of ["appearance", "connections", "data", "tutorial"]) {
    await page.locator("#settings-tab-" + tab).click();
    menu.push(await top(".settings-tabs"));
  }
  assert.equal(new Set(menu).size, 1, "settings menu moved: " + menu);
  await page.locator("#settings-dialog .close").click();
  await page.locator('[aria-label="Поиск"]:visible').first().click();
  const field = page.locator("#search-dialog input[type=search]").first();
  const line = [];
  for (const [words, results] of [
    ["", false],
    ["Дело", true],
    ["нет такого", false],
  ]) {
    await field.fill(words);
    if (results) await page.locator(".search-result").nth(20).waitFor();
    else
      await page.waitForFunction(
        () => !document.querySelector(".search-result"),
      );
    line.push(Math.round((await field.boundingBox()).y));
  }
  assert.equal(new Set(line).size, 1, "search field moved: " + line);
  await page.locator("#search-dialog .close").click();
}
/** Buttons at the bottom of the open window that a click would not reach. */
const covered = (page) =>
  page.evaluate(() => {
    const overlay = [...document.querySelectorAll(".overlay")].find(
        (item) => !item.hidden,
      ),
      dialog = overlay.querySelector(".dialog");
    const buttons = [...overlay.querySelectorAll(".dialog-actions button")];
    return {
      scrolls: dialog.scrollHeight > dialog.clientHeight + 1,
      sideways: dialog.scrollWidth > dialog.clientWidth + 1,
      hidden: buttons
        .filter((button) => button.getClientRects().length)
        .filter((button) => {
          const box = button.getBoundingClientRect();
          const hit = document.elementFromPoint(
            box.x + box.width / 2,
            box.y + box.height / 2,
          );
          return !button.contains(hit);
        })
        .map((button) => button.textContent.trim()),
    };
  });
const setTime = (page, id, value) =>
  page.evaluate(
    ([field, time]) => {
      const input = document.querySelector(field);
      input.value = time;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [id, value],
  );
const times = (page) =>
  page.evaluate(() =>
    ["#event-start", "#event-end"]
      .map((id) => document.querySelector(id).value)
      .join("–"),
  );
const openSaved = async (page) => {
  await page.locator(".event-open:visible").first().click();
  await page.locator("#event-dialog").waitFor();
};

try {
  const page = await open({ width: 1280, height: 640 });
  await openSaved(page);
  assert.deepEqual(await covered(page), {
    scrolls: true,
    sideways: false,
    hidden: [],
  });
  await page.screenshot({ path: out + "/event-desktop.png" });
  assert.equal(
    await page.evaluate(() => document.activeElement.id),
    "event-name",
    "with a keyboard at hand the name is ready for typing",
  );

  await setTime(page, "#event-start", "20:30");
  assert.equal(await times(page), "20:30–21:15");
  // The day ends at midnight, but the length comes back with an earlier start.
  await setTime(page, "#event-start", "23:50");
  assert.equal(await times(page), "23:50–00:00");
  await setTime(page, "#event-start", "08:00");
  assert.equal(await times(page), "08:00–08:45");
  await setTime(page, "#event-end", "07:30");
  await page.locator('#event-form button[type="submit"]').click();
  assert.equal(
    await page.locator("#event-error").innerText(),
    "Конец должен быть позже начала.",
  );
  // An impossible length is not carried over: the chosen end stays.
  await setTime(page, "#event-start", "07:00");
  assert.equal(await times(page), "07:00–07:30");
  await page.locator('#event-form button[type="submit"]').click();
  assert.equal(await page.locator("#event-dialog").isVisible(), false);
  assert.deepEqual(
    await page.evaluate(() => {
      const { start, end, duration } =
        window.testRuntime.snapshot().data.events[0];
      return [start, end, duration];
    }),
    ["07:00", "07:30", 30],
  );

  // Thirty overdue tasks: the choice below them needs no scrolling.
  await page.locator("#overdue-open").click();
  assert.deepEqual(await covered(page), {
    scrolls: true,
    sideways: false,
    hidden: [],
  });
  await page.screenshot({ path: out + "/overdue-desktop.png" });
  await page.getByRole("button", { name: "Не сейчас" }).click();

  // Names are not logins, passwords stay with the password manager.
  assert.deepEqual(
    await page.evaluate(() =>
      ["#event-name", "#task-name", "#capture-text"].map(
        (id) => document.querySelector(id).autocomplete,
      ),
    ),
    ["off", "off", "off"],
  );
  assert.equal(
    await page.evaluate(
      () =>
        [...document.querySelectorAll('input[type="password"]')].filter(
          (input) => input.autocomplete === "off" && !input.id,
        ).length,
    ),
    0,
  );
  await page.close();

  const phone = await open({ width: 432, height: 700 }, { touch: true });
  await staysInPlace(phone);
  const typing = () =>
    phone.evaluate(() =>
      document.activeElement.matches("input,textarea")
        ? document.activeElement.id
        : "",
    );
  await openSaved(phone);
  assert.equal(await typing(), "", "a filled form waits for a tap");
  assert.deepEqual((await covered(phone)).hidden, []);
  await phone.screenshot({ path: out + "/event-phone.png" });
  await phone.locator("#event-name").tap();
  assert.equal(await typing(), "event-name");
  await phone.locator("#event-dialog .button[data-close]").tap();
  await phone.evaluate(() => document.querySelector("#event-open").click());
  assert.equal(await typing(), "event-name", "an empty form is ready to type");
  await phone.close();

  const wide = await open({ width: 1280, height: 900 });
  await staysInPlace(wide);
  // What unfolds grows downwards: the clicked line stays under the pointer while
  // there is room below, and the window never leaves the screen.
  for (const [height, steady] of [
    [1600, true],
    [900, false],
  ]) {
    await wide.setViewportSize({ width: 1280, height });
    await wide.evaluate(() => document.querySelector("#event-open").click());
    const more = wide.locator("#event-form summary:visible").first(),
      before = (await more.boundingBox()).y;
    await more.click();
    await wide.locator("#event-description").waitFor();
    if (steady)
      assert.ok(Math.abs((await more.boundingBox()).y - before) < 1.5);
    const box = await wide.locator("#event-dialog .dialog").boundingBox();
    assert.ok(box.y >= 0 && box.y + box.height <= height, JSON.stringify(box));
    assert.deepEqual((await covered(wide)).hidden, []);
    await wide.locator("#event-dialog .button[data-close]").click();
    assert.equal(await wide.locator("#event-dialog").isVisible(), false);
  }
  // The menu and the settings button stay in view on a long page.
  await wide.evaluate(() => {
    document.querySelector(".main").style.minHeight = "4000px";
  });
  for (const top of [0, 1500, 4000]) {
    await wide.evaluate((y) => window.scrollTo(0, y), top);
    const panel = await wide.locator(".sidebar").boundingBox(),
      settings = await wide.locator(".sidebar .settings-link").boundingBox();
    assert.deepEqual([panel.y, panel.height], [0, 900], "scrolled to " + top);
    assert.ok(settings.y > 0 && settings.y + settings.height <= 900);
  }
  await wide.close();

  const english = await open({ width: 1280, height: 900 }, { language: "en" });
  await openSaved(english);
  await setTime(english, "#event-end", "09:00");
  await english.locator('#event-form button[type="submit"]').click();
  // Messages are translated right before the next frame is painted.
  await english
    .locator("#event-error")
    .filter({ hasText: /^\s*The end must be later than the start\.\s*$/ })
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("window forms: ok");
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const errors = [];
async function open(options, query = "") {
  const context = await browser.newContext(options);
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html" + query);
  await page.waitForFunction(() => !!window.testRuntime);
  return page;
}
const start = (page) =>
  page.evaluate(() => window.testRuntime.startTutorialIfNew());
const empty = (page) =>
  page.evaluate(() => {
    const next = window.testRuntime.snapshot();
    for (const key of ["tasks", "events", "thoughts", "projects"])
      next.data[key] = [];
    window.testRuntime.applyRemote(next);
  });
const records = (page) =>
  page.evaluate(() => {
    const { data } = window.testRuntime.snapshot();
    return JSON.stringify(
      Object.entries(data).filter(
        ([, value]) => Array.isArray(value) && value.length,
      ),
    );
  });
const card = (page) => page.locator(".tutorial-card");
const next = (page) => card(page).locator(".button-primary").click();
/** Every step fits the screen, lights a real control and reads in short parts. */
async function walk(page) {
  const titles = [],
    texts = [];
  for (;;) {
    await page.waitForTimeout(260);
    titles.push(await page.locator("#tutorial-title").innerText());
    texts.push(await page.locator("#tutorial-text p").allInnerTexts());
    const state = await page.evaluate(() => {
      const box = document
          .querySelector(".tutorial-card")
          .getBoundingClientRect(),
        spot = document.querySelector(".tutorial-spot").getBoundingClientRect(),
        lit = document.querySelector("#tutorial").dataset.spot === "true";
      return {
        lit,
        inside:
          box.left >= 0 &&
          box.top >= 0 &&
          box.right <= innerWidth + 1 &&
          box.bottom <= innerHeight + 1,
        overlap:
          lit &&
          box.right > spot.left &&
          box.left < spot.right &&
          box.bottom > spot.top &&
          box.top < spot.bottom,
      };
    });
    assert.ok(state.inside, titles.at(-1) + ": card stays on the screen");
    assert.ok(!state.overlap, titles.at(-1) + ": card leaves the target free");
    assert.equal(
      state.lit,
      !["Виджеты на экране телефона", "Быстрые клавиши", "Готово!"].includes(
        titles.at(-1),
      ),
      titles.at(-1) + ": the described control is on the page",
    );
    if (titles.at(-1) === "Готово!") break;
    assert.ok(titles.length < 40, "The tutorial ends");
    await next(page);
  }
  for (const [index, parts] of texts.entries()) {
    assert.ok(parts.length > 1, titles[index] + ": the text has paragraphs");
    for (const part of parts)
      assert.ok(part.length <= 140, titles[index] + ": short paragraphs");
  }
  return { titles, words: texts.flat().join(" ") };
}
try {
  // Somebody who already has records is never interrupted.
  const phone = await open(
    { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    "?mobile=1",
  );
  assert.equal(await start(phone), false);
  await empty(phone);
  const before = await records(phone);

  // First start: the menu can be skipped outright and does not come back.
  assert.equal(await start(phone), true);
  assert.equal(
    await phone.evaluate(() => document.querySelector(".app").inert),
    true,
  );
  assert.equal(await phone.locator(".tutorial-chapter:visible").count(), 8);
  await card(phone).getByRole("button", { name: "Пропустить" }).click();
  assert.equal(await phone.locator("#tutorial").isHidden(), true);
  assert.equal(
    await phone.evaluate(() => document.querySelector(".app").inert),
    false,
  );
  assert.equal(await start(phone), false);

  // Settings always offer it again; walk through every step.
  await phone.locator(".mobile-settings").click();
  await phone.locator("#settings-tab-tutorial").click();
  await phone.locator(".tutorial-restart").click();
  const onPhone = await walk(phone);
  assert.ok(onPhone.titles.includes("Виджеты на экране телефона"));
  assert.doesNotMatch(onPhone.words, /Ctrl|мыш|Windows/i);
  assert.match(onPhone.words, /пальцем/);
  assert.equal(onPhone.titles.length, 25);
  await next(phone);
  assert.equal(await phone.locator("#tutorial").isHidden(), true);
  assert.equal(await phone.locator("#page-title").innerText(), "Главная");
  assert.equal(await records(phone), before, "The tutorial changes no records");
  // Back after the tutorial must not replay the pages it visited.
  await phone.evaluate(() =>
    window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
  );
  assert.equal(await phone.locator("#page-title").innerText(), "Главная");

  // Desktop: keyboard, a single chapter, and leaving in the middle.
  const desktop = await open({ viewport: { width: 1280, height: 800 } });
  await desktop.locator(".settings-link").first().click();
  await desktop.locator("#settings-tab-tutorial").click();
  await desktop.locator(".tutorial-restart").click();
  const onDesktop = await walk(desktop);
  assert.equal(onDesktop.titles.length, 25);
  assert.ok(onDesktop.titles.includes("Быстрые клавиши"));
  assert.doesNotMatch(onDesktop.words, /пальц|за точки|в настройках телефона/i);
  await next(desktop);
  await desktop.locator(".settings-link").first().click();
  await desktop.locator("#settings-tab-tutorial").click();
  await desktop
    .locator("#settings-panel-tutorial .tutorial-chapter")
    .filter({ hasText: "Финансы" })
    .click();
  assert.equal(
    await desktop.locator("#tutorial-title").innerText(),
    "Шаг 1. Счёт",
  );
  await desktop.keyboard.press("ArrowRight");
  assert.match(await desktop.locator("#tutorial-title").innerText(), /^Шаг 2/);
  await desktop.keyboard.press("ArrowLeft");
  await desktop.keyboard.press("Escape");
  assert.equal(await desktop.locator(".tutorial-chapter:visible").count(), 8);
  await desktop.keyboard.press("Escape");
  assert.equal(await desktop.locator("#tutorial").isHidden(), true);
  await desktop.locator("#home-add").click();
  assert.ok(await desktop.locator("#task-add").isVisible());

  // A widget request takes over without marking the tutorial as seen.
  const widget = await open(
    { viewport: { width: 390, height: 844 } },
    "?mobile=1",
  );
  await empty(widget);
  assert.equal(await start(widget), true);
  await widget.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent("orvim:widget-action", { detail: { action: "task" } }),
    ),
  );
  assert.equal(await widget.locator("#tutorial").isHidden(), true);
  assert.ok(await widget.locator("#capture-text").isVisible());
  await widget.locator("#capture-text").fill("Из виджета");
  await widget.locator("#capture-dialog .close[data-close]").click();
  await widget.getByRole("button", { name: "Не сохранять" }).click();
  assert.equal(await start(widget), true);

  // Finance: the first account can be created from an unfinished expense.
  const money = await open({ viewport: { width: 390, height: 844 } });
  await money.locator('[data-page="life"]:visible').click();
  await money.locator('[data-life-tab="finances"]:visible').click();
  assert.equal(
    await money.locator(".finance-journal-empty").innerText(),
    "Здесь появятся ваши расходы и доходы.",
  );
  await money.getByRole("button", { name: "Доход", exact: true }).click();
  await money.locator("#finance-amount").fill("500");
  await money.locator(".finance-payment-add").click();
  await money.locator("#account-name").fill("Наличные");
  await money.locator('#finance-accounts-dialog button[type="submit"]').click();
  assert.equal(await money.locator("#finance-amount").inputValue(), "500");
  assert.equal(
    await money.locator(".finance-payment-option").getAttribute("aria-pressed"),
    "true",
  );
  await money.locator('#finance-dialog-form button[type="submit"]').click();
  assert.equal(await money.locator(".finance-journal-entry").count(), 1);
  const colors = await money.evaluate(() => {
    const rows = window.testRuntime.snapshot().data.financeCategories;
    return ["Еда", "Зарплата"].map(
      (name) => rows.find((row) => row.name === name).color,
    );
  });
  assert.notEqual(colors[0], colors[1]);
  // Untouched old defaults are separated; a colour picked by hand is kept.
  for (const [food, salary, expected] of [
    ["#379768", "#379768", "#d8604e"],
    ["#379768", "#112233", "#379768"],
  ])
    assert.equal(
      await money.evaluate(
        ([food, salary]) => {
          const next = window.testRuntime.snapshot();
          next.data.financeCategories = [
            { name: "Еда", color: food, type: "expense" },
            { name: "Зарплата", color: salary, type: "income" },
          ];
          window.testRuntime.applyRemote(next);
          return window.testRuntime.snapshot().data.financeCategories[0].color;
        },
        [food, salary],
      ),
      expected,
    );
  assert.deepEqual(errors, []);
  console.log("Tutorial, skip and replay, first account and colours passed");
} finally {
  await browser.close();
}

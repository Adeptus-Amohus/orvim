// Money, food, training, project search and the date picker: small mistakes
// that put a record in the wrong place, hid it or lost what was typed.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url =
  (process.env.UI_TEST_URL || "http://127.0.0.1:5180") +
  "/tests/browser-harness.html";
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
let checks = 0;
const equal = (actual, expected, message) => {
  assert.deepEqual(actual, expected, message);
  checks++;
};
const match = (actual, expected, message) => {
  assert.match(actual, expected, message);
  checks++;
};
async function open(width, height, change, time = "2026-12-24T12:00:00") {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 700,
    // The strip of days must not still be moving when the next step comes.
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date(time) });
  await page.goto(url);
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate((change) => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    Object.assign(next.data, change, {
      nextId: 9000,
      uiPreferences: { ...next.data.uiPreferences, ...change.uiPreferences },
    });
    window.testRuntime.applyRemote(next);
  }, change);
  return page;
}
const data = (page) => page.evaluate(() => window.testRuntime.snapshot().data);
const set = (page, selector, value) =>
  page.locator(selector).evaluate((node, value) => {
    node.value = value;
    for (const type of ["input", "change"])
      node.dispatchEvent(new Event(type, { bubbles: true }));
  }, value);
const go = (page, name) =>
  page.locator(`[data-page="${name}"]:visible`).first().click();
const section = async (page, name) => {
  await go(page, "life");
  await page.locator(`[data-life-tab="${name}"]:visible`).first().click();
};
const back = (page) =>
  page.evaluate(() =>
    window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
  );
const beside = (page, id) =>
  page.locator("#" + id).click({ position: { x: 4, y: 4 } });
const text = async (locator) => (await locator.innerText()).replace(/\s/g, " ");
const button = (page, name) => page.getByRole("button", { name, exact: true });

const account = (key, name, currency) => ({
  key,
  name,
  currency,
  opening: 0,
  from: "2025-01-01",
});
const entry = (id, date, amount, note, extra = {}) => ({
  id,
  postedAt: id,
  date,
  type: "expense",
  amount,
  note,
  currency: "KZT",
  category: "Другое",
  accountKey: "kaspi",
  ...extra,
});
const income = { type: "income", category: "Зарплата" };

async function money(width, height) {
  const page = await open(width, height, {
      financeCurrency: "KZT",
      financeLogs: [
        entry(1, "2025-12-01", 1000, "Копилка", income),
        entry(2, "2025-12-30", 400, "Ёлка"),
        entry(3, "2026-12-01", 700000, "Аванс", income),
        entry(4, "2026-12-03", 10500, "Стоматолог"),
        entry(5, "2026-12-18", 38500, "Билеты"),
        entry(6, "2026-12-28", 5000, "Подарки"),
        entry(7, "2026-12-01", 405, "Отпуск", {
          ...income,
          currency: "USD",
          accountKey: "usd",
        }),
        entry(8, "2026-12-01", 900, "Сдача", { ...income, accountKey: "cash" }),
      ],
      uiPreferences: {
        financeLedgerVersion: 1,
        lastFinanceAccount: "kaspi",
        financeAccounts: [
          account("kaspi", "Карта Kaspi", "KZT"),
          account("cash", "Наличные", "KZT"),
          account("usd", "Доллары", "USD"),
        ],
      },
    }),
    form = page.locator("#finance-dialog"),
    chosen = form.locator('.finance-payment-option[aria-pressed="true"]'),
    row = (name) => page.locator(".finance-journal-entry", { hasText: name }),
    add = () => page.locator(".finance-journal-actions button").first().click(),
    leave = () => form.locator(".close").click();
  await section(page, "finances");
  const templates = page.locator("summary", { hasText: "Частые операции" });
  equal(await templates.isVisible(), false, "there are no templates yet");

  // The chosen currency decides which account is offered.
  await page.locator(".finance-accounts-toggle").click();
  await page.locator('.finance-currency-total[data-currency="USD"]').click();
  await add();
  match(await text(chosen), /Доллары/, "the account of the chosen currency");
  await page.locator("#finance-amount").fill("20");
  await form.locator("label", { hasText: "Сохранить как шаблон" }).click();
  await form.locator('button[type="submit"]').click();
  const saved = (await data(page)).financeLogs.at(-1);
  equal([saved.amount, saved.currency, saved.accountKey], [20, "USD", "usd"]);

  // A saved template can be used right away.
  await templates.click();
  await page.locator(".finance-template-chip .experience-chip").click();
  equal(await page.locator("#finance-amount").inputValue(), "20");
  await leave();
  equal(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <=
        document.documentElement.clientWidth,
    ),
    true,
    "the page is not wider than the screen",
  );

  // Two accounts and the last one in another currency: nothing is guessed.
  await page.locator('.finance-currency-total[data-currency="KZT"]').click();
  await add();
  equal(await chosen.count(), 0, "the account is chosen by hand");
  await leave();

  // On December 12 the tickets of December 18 were not paid yet.
  await row("Билеты").click();
  await set(page, "#finance-date", "2026-12-12");
  match(
    await text(form.locator(".finance-payment-effect")),
    /Остаток после: 651 600/,
  );
  await leave();
  await button(page, "Не сохранять").click();

  // A planned payment is in its month, and a search covers all the time.
  const period = (name) =>
    page.locator(".finance-journal .segments button", { hasText: name });
  equal(await row("Подарки").count(), 0, "not in the last 7 days");
  await period("Месяц").click();
  equal(await row("Подарки").count(), 1, "the 28th belongs to December");
  await period("Неделя").click();
  const search = page.locator(".finance-transaction-search");
  await search.fill("подарки");
  equal(await row("Подарки").count(), 1, "found ahead");
  await search.fill("ёлка ");
  equal(await row("Ёлка").count(), 1, "found a year ago");
  match(await text(page.locator(".finance-journal-day")), /30 дек\. 2025/);
  await search.fill(" ");
  equal(await row("Ёлка").count(), 0, "a space is not a search");
  await page.close();
}

async function health() {
  const page = await open(360, 640, {
      foodTarget: 0,
      lifePreferences: { weight: true },
      checkins: [
        {
          at: Date.parse("2026-12-24T12:00:00"),
          mood: 4,
          energy: 3,
          stress: 2,
        },
      ],
      weightLogs: [
        { id: 20, date: "2026-12-10", kg: 82.3 },
        { id: 21, date: "2026-12-22", kg: 81.7 },
        { id: 22, date: "2026-12-30", kg: 60 },
      ],
      foodLogs: [
        {
          id: 30,
          date: "2026-12-23",
          name: "Каша",
          calories: 105.47,
          protein: 0,
          fat: 0,
          carbs: 0,
        },
      ],
      stepLogs: [
        {
          date: "2026-12-23",
          count: 5000,
          source: "health-connect",
          manualOverride: false,
        },
        {
          date: "2026-12-24",
          count: 30000,
          source: "manual",
          manualOverride: true,
        },
      ],
      workouts: [
        {
          id: 41,
          trainingKey: "run",
          date: "2026-12-20",
          name: "Бег",
          time: "08:00",
          duration: 30,
          done: true,
        },
      ],
      trainingGoals: [
        {
          id: 42,
          goalKey: "goal",
          name: "Пробежки",
          kind: "count",
          calculation: "latest",
          unit: "тренировок",
          focus: "Тренировки",
          baseline: 0,
          current: 0,
          target: 4,
          from: "2026-12-01",
          until: "",
          history: [{ at: 1, value: 0, initial: true }],
        },
      ],
    }),
    ask = page.locator("#unsaved-changes");
  await section(page, "food");
  // Any whole number is a goal.
  await page.locator(".food-calorie-details > summary").click();
  await page.locator("#food-target").fill("2130");
  await page.locator("#food-target").blur();
  equal((await data(page)).foodTarget, 2130);
  equal(
    await page.locator("#food-target").evaluate((node) => node.checkValidity()),
    true,
  );

  // A weight written for a later day is not the weight of today.
  const card = page.locator("#nutrition-weight"),
    weight = page.locator("#body-weight-dialog");
  match(await text(card), /81,7 кг/);
  await card.click();
  await weight
    .locator(".life-tracking-row button", { hasText: "82,3" })
    .click();
  await page.locator("#body-weight-kg").fill("82.1");
  await weight.locator('button[type="submit"]').click();
  equal(await page.locator("#body-weight-date").inputValue(), "2026-12-24");
  await page.locator("#body-weight-kg").fill("81.5");
  await beside(page, "body-weight-dialog");
  equal(await ask.isVisible(), true, "a tap outside asks about the weight");
  await button(page, "Вернуться к правке").click();
  await weight.locator('button[type="submit"]').click();
  equal(
    (await data(page)).weightLogs.map((row) => [row.date, row.kg]),
    [
      ["2026-12-10", 82.1],
      ["2026-12-22", 81.7],
      ["2026-12-30", 60],
      ["2026-12-24", 81.5],
    ],
  );
  await beside(page, "body-weight-dialog");
  equal(await weight.isVisible(), false, "nothing to ask about");

  await button(page, "Повторить вчера").click();
  match(await text(page.locator("#food-repeat-dialog")), /Каша · 105,47 ккал/);
  await page.locator("#food-repeat-dialog .close").click();

  // The button that removes a record is not called "Cancel" any more.
  await page.locator("#water-settings").click();
  const undo = page.locator("#water-undo");
  equal((await text(undo)).trim(), "Убрать последнюю запись");
  equal(
    await undo.evaluate((node) => {
      const own = node.getBoundingClientRect(),
        box = node.closest(".dialog").getBoundingClientRect();
      return (
        own.left >= box.left &&
        own.right <= box.right &&
        node.scrollWidth <= node.clientWidth
      );
    }),
    true,
    "the label fits a narrow phone",
  );
  await page.locator("#water-dialog .close").click();

  // Steps written by hand can be deleted, the imported ones cannot.
  await section(page, "training");
  const steps = page.locator("#steps-edit-dialog"),
    remove = steps.locator("button", { hasText: "Удалить запись" }),
    today = page.locator("#life-training-view button", {
      hasText: "изменить",
    }),
    days = async () => (await data(page)).stepLogs.map((row) => row.date);
  await today.click();
  await remove.click();
  equal(await days(), ["2026-12-23"]);
  await button(page, "Отменить").click();
  equal(await days(), ["2026-12-23", "2026-12-24"]);
  await set(page, "#training-plan-date", "2026-12-23");
  await today.click();
  equal(await page.locator("#steps-edit-count").inputValue(), "5000");
  equal(await remove.isVisible(), false);
  await steps.locator(".close").click();

  await page
    .locator("#life-training-view [aria-expanded]", {
      hasText: "1 цель, достигнуто 0",
    })
    .click();
  await page.locator(".training-goal-item > button").first().click();
  equal(
    await page.locator(".training-goal-history-row strong").innerText(),
    "1 тренировка",
  );
  await page.locator("#training-goal-detail-dialog .close").click();

  // A category of a past day opens the same day.
  await go(page, "life");
  await page.locator("#life-checkin-open").click();
  await set(page, "#life-day-date", "2026-12-20");
  await page
    .locator(".life-day-category", { hasText: "Тренировка" })
    .first()
    .click();
  equal(await page.locator("#training-plan-date").inputValue(), "2026-12-20");
  await page.close();
}

async function training() {
  const page = await open(360, 780, {
      exercises: [
        {
          id: 51,
          exerciseKey: "a",
          name: "Приседания",
          unit: "кг",
          duration: 9,
        },
        { id: 52, exerciseKey: "b", name: "Планка", unit: "мин", duration: 9 },
      ],
    }),
    ask = page.locator("#unsaved-changes"),
    plan = page.locator("#training-edit-dialog"),
    goal = page.locator("#training-goal-dialog"),
    exercise = page.locator("#exercise-edit-dialog"),
    library = page.locator("#exercise-library-dialog"),
    own = (host) => host.locator("button", { hasText: "Своё упражнение" }),
    keep = () => button(page, "Вернуться к правке").click(),
    drop = () => button(page, "Не сохранять").click();
  await section(page, "training");
  for (const [window, start, name] of [
    [plan, "+ Запланировать", "#workout-title"],
    [goal, "+ Цель", "#training-goal-name"],
  ]) {
    const id = await window.getAttribute("id"),
      ways = {
        "×": (node) => node.locator(".close").click(),
        beside: async (node) => beside(page, await node.getAttribute("id")),
        back: () => back(page),
        Escape: () => page.keyboard.press("Escape"),
      };
    await button(page, start).click();
    await window.locator(".close").click();
    equal(await window.isVisible(), false, id + " closes when empty");
    await button(page, start).click();
    await page.locator(name).fill("Ноги");
    for (const [way, leave] of Object.entries(ways)) {
      await leave(window);
      equal(await ask.isVisible(), true, `${id}: ${way} asks`);
      await keep();
      // An exercise window leads back to the one it was opened from.
      await own(window).click();
      equal(await exercise.isVisible(), true);
      await leave(exercise);
      equal(await ask.isVisible(), false, "nothing was typed there");
      equal(await window.isVisible(), true, `${id}: ${way} returns`);
      equal(await page.locator(name).inputValue(), "Ноги");
    }
    await own(window).click();
    await page.locator("#exercise-new-name").fill("Выпады");
    await back(page);
    await drop();
    equal(await window.isVisible(), true, "only the exercise is dropped");
    await own(window).click();
    await exercise.locator("button", { hasText: "Отмена" }).click();
    equal(await window.isVisible(), true, "cancel returns as well");
    await window.locator(".close").click();
    equal(await ask.isVisible(), true, "the name is still protected");
    await drop();
    equal(await window.isVisible(), false);
    await button(page, start).click();
    await page.locator(name).fill("Ноги");
    await window.locator("button", { hasText: "Отмена" }).click();
    equal(await ask.isVisible(), false, "cancel drops without a question");
    equal(await window.isVisible(), false);
  }

  await button(page, "Упражнения").click();
  const find = library.locator('input[type="search"]');
  await find.fill("план");
  for (const start of [
    own(library),
    library.locator('[aria-label="Изменить упражнение"]'),
  ]) {
    await start.click();
    await back(page);
    equal(await library.isVisible(), true, "back to the list");
    equal(await find.inputValue(), "план", "with the same search");
  }
  await own(library).click();
  await page.locator("#exercise-new-name").fill("Выпады");
  await exercise.locator('button[type="submit"]').click();
  match(await text(library), /Выпады/, "a new exercise is seen in the list");
  await page.close();
}

async function picker(width, height) {
  const page = await open(width, height, {}),
    layer = page.locator(".rounded-picker-layer"),
    year = layer.locator('[aria-label="Год"]'),
    day = (name) =>
      layer.locator(".rounded-date-option", {
        hasText: new RegExp(`^${name}$`),
      }),
    choose = layer.locator(".button-primary");
  await section(page, "training");
  await button(page, "+ Запланировать").click();
  // The press on a day comes right after typing, while the field has the focus.
  for (const [typed, number, expected] of [
    ["27", "5", "2027-12-05"],
    ["2031", "6", "2031-12-06"],
    ["", "7", "2031-12-07"],
    ["203", "8", "2031-12-08"],
  ]) {
    await page.locator('[data-control-for="workout-date"]').click();
    await year.click();
    await page.keyboard.press("Control+A");
    await page.keyboard.press("Delete");
    await page.keyboard.type(typed);
    await day(number).click();
    equal(await day(number).getAttribute("aria-pressed"), "true", typed);
    equal(await year.inputValue(), expected.slice(0, 4));
    await choose.click();
    equal(await page.locator("#workout-date").inputValue(), expected);
  }
  await page.locator('[data-control-for="workout-time"]').click();
  const [hours, minutes] = await layer.locator("input").all();
  await hours.fill("7");
  await minutes.fill("75");
  await page.keyboard.press("Enter");
  equal(await layer.isVisible(), true, "wrong minutes stay on the screen");
  await minutes.fill("45");
  await page.keyboard.press("Enter");
  equal(await layer.isVisible(), false, "Enter confirms the time");
  equal(await page.locator("#workout-time").inputValue(), "07:45");
  equal(await page.locator("#training-edit-dialog").isVisible(), true);
  await page.close();
}

async function projects(width, height) {
  const task = (id, title, date, done) => ({
      id,
      title,
      date,
      done,
      context: "Ремонт",
      description: "",
    }),
    page = await open(width, height, {
      projects: [
        { id: 1, name: "Ремонт", description: "", tone: "sun" },
        { id: 2, name: "Сад", description: "", tone: "pine" },
      ],
      tasks: [
        task(100, "Купить краску", "2026-12-24", false),
        ...Array.from({ length: 30 }, (_, index) =>
          task(
            200 + index,
            "Готовое дело " + index,
            "2026-11-" + String(index + 1).padStart(2, "0"),
            true,
          ),
        ),
        task(300, "Замер окон", "2026-02-03", true),
      ],
    }),
    search = page.locator("#project-task-search"),
    nothing = page.locator("#project-search-empty"),
    cards = page.locator(".project-board-card:visible"),
    caret = () =>
      page.evaluate(() => {
        const node = document.activeElement;
        return [node.id, node.value, node.selectionStart];
      }),
    pick = async (name) => {
      await page.locator("#project-list-toggle").click();
      await page.locator(".project-option", { hasText: name }).click();
    };
  await go(page, "projects");
  await pick("Ремонт");
  for (const view of ["board", "list"]) {
    await page.locator(`[data-project-view="${view}"]`).click();
    equal(await nothing.isVisible(), false);
    await search.click();
    await page.keyboard.type("аски");
    equal(await caret(), ["project-task-search", "аски", 4], "keeps typing");
    await page.keyboard.press("Home");
    await page.keyboard.type("кр");
    equal(await caret(), ["project-task-search", "краски", 2], "in the middle");
    equal(await cards.count(), 0);
    equal(await nothing.isVisible(), true, "says that nothing was found");
    equal((await nothing.innerText()).trim(), "Ничего не найдено");
    await search.fill("краск");
    equal(await nothing.isVisible(), false);
    equal(await cards.count(), 1);
    // Finished tasks are found under the folded column and beyond its limit.
    await search.fill("замер");
    equal(await cards.count(), 1, `${view}: an old finished task is found`);
    equal(await nothing.isVisible(), false);
    await page.keyboard.press("Escape");
    equal(await search.inputValue(), "");
    equal(await cards.count(), view === "board" ? 1 : 21, "as before");
  }
  await search.fill("нет такого");
  await pick("Сад");
  equal(await search.inputValue(), "", "another project starts without it");
  equal(await nothing.isVisible(), false);
  await page.close();
}

async function overdue() {
  // The day of someone who starts it at 22:00 is the calendar day until then.
  for (const [start, time, offered] of [
    ["22:00", "10:00", true],
    ["22:00", "23:00", true],
    ["05:00", "03:00", false],
    ["05:00", "10:00", true],
  ]) {
    const page = await open(
      1280,
      800,
      {
        lifePreferences: { personalDay: { enabled: true, start } },
        tasks: [
          {
            id: 100,
            title: "Вчерашняя",
            date: "2026-12-23",
            context: "Личное",
            done: false,
          },
        ],
      },
      `2026-12-24T${time}:00`,
    );
    equal(
      await page.evaluate(() => window.testRuntime.enableOverdueOffer()),
      offered,
      `the day starts at ${start}, now it is ${time}`,
    );
    await page.close();
  }
}

try {
  for (const [width, height] of [
    [390, 844],
    [1440, 900],
  ]) {
    await money(width, height);
    await picker(width, height);
    await projects(width, height);
  }
  await health();
  await training();
  await overdue();
  equal(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

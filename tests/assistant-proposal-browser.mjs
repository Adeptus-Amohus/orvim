// A proposal of the assistant is read by a person: records have names, not
// numbers, values are words, and a refusal says what to do.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
let checks = 0;
const equal = (actual, expected, message) => {
  assert.equal(actual, expected, message);
  checks++;
};
const ok = (value, message) => {
  assert.ok(value, message);
  checks++;
};
const upsert = (collection, data, id = null) => ({
  operation: "upsert",
  collection,
  id,
  data: JSON.stringify(data),
});
const remove = (collection, id) => ({
  operation: "delete",
  collection,
  id,
  data: null,
});

async function open(language) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  // The records below are of December 2026: a later year adds itself to a date.
  await page.clock.install({ time: new Date("2026-12-24T12:00:00") });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    "http://127.0.0.1:5180/tests/browser-harness.html?mobile=1&ux22=1",
  );
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate((language) => {
    window.testLan();
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = next.data;
    data.languageMode = language;
    data.foodLogs = [
      {
        id: 801,
        date: window.testDay,
        name: "Плов",
        calories: 560.5,
        protein: 20.5,
        fat: 22,
        carbs: 60,
      },
    ];
    data.tasks = [
      {
        id: 803,
        title: "Старая задача",
        context: "Задачи без проекта",
        date: window.testDay,
        done: false,
      },
    ];
    data.uiPreferences.financeAccounts = [
      {
        key: "cash",
        name: "Наличные",
        currency: "KZT",
        opening: 0,
        from: "2026-01-01",
      },
    ];
    data.financeLogs = [
      {
        id: 805,
        date: "2026-12-01",
        type: "income",
        amount: 5000,
        currency: "KZT",
        category: "Другое",
        note: "",
        accountKey: "cash",
      },
    ];
    data.foodLogs.push({ ...data.foodLogs[0], id: 802, name: "Чай" });
    data.waterLogs = [{ id: 806, date: window.testDay, ml: 300 }];
    data.projects.push({
      id: 807,
      name: "Старый проект",
      description: "",
      tone: "sun",
    });
    data.nextId = 9000;
    window.testRuntime.applyRemote(next);
    window.testServices.readDocument = async () => ({
      ...window.testRuntime.snapshot(),
      revision: 1,
    });
  }, language);
  await page.locator(".ai-open:visible").first().click();
  return { page, errors };
}
async function ask(page, changes) {
  await page.evaluate((changes) => {
    window.testAnswer = { message: "ok", changes };
  }, changes);
  await page.locator("#ai-prompt").fill("Проверка");
  await page.locator("#ai-send").click();
}
const heads = (page) =>
  page.locator("#ai-changes .ai-change strong").allTextContents();

try {
  const { page, errors } = await open("ru");
  await ask(page, [
    // Neither a project nor a mark: the app knows both by itself.
    upsert("tasks", { title: "Купить молоко", date: "2027-01-03" }),
    upsert("tasks", { title: "Новая", date: "" }, 803),
    upsert("sleepLogs", { date: "2026-12-23", hours: 7.5 }),
    upsert("financeLogs", {
      date: "2026-12-24",
      type: "expense",
      amount: 1200.5,
      currency: "KZT",
      category: "Транспорт",
      accountKey: "cash",
    }),
    upsert("stepLogs", { date: "2026-12-23", count: 12500 }),
    remove("foodLogs", 801),
    upsert("foodLogs", { name: "Чай с мёдом", calories: 40 }, 802),
    remove("waterLogs", 806),
    remove("projects", 807),
  ]);
  await page.locator("#ai-changes .ai-change").first().waitFor();
  const [added, edited, sleep, finance, steps, removed, renamed, water, plan] =
    await heads(page);
  equal(added, "Добавить · Задачи · Купить молоко", "new record by its name");
  equal(edited, "Изменить · Задачи · Старая задача", "edited one as it was");
  ok(sleep.startsWith("Добавить · Сон · 23 дек."), "sleep by its day");
  ok(/^Добавить · Финансы · 1\s200,50\s₸$/.test(finance), "money by its sum");
  // The harness has steps of that day already.
  equal(steps, "Изменить · Шаги · 23 дек.", "steps by their day");
  equal(removed, "Удалить · Питание · Плов", "a deleted meal has a name");
  equal(renamed, "Изменить · Питание · Чай", "a renamed meal: the old name");
  ok(
    (await page.locator("#ai-changes .ai-food-amount").innerText()).startsWith(
      "Чай с мёдом · ",
    ),
    "a renamed meal: the new name",
  );
  equal(water, "Удалить · Вода · 300 мл", "water by its amount");
  equal(plan, "Удалить · Проекты · Старый проект", "a deleted project");
  equal(
    await page
      .locator("#ai-changes .ai-change")
      .nth(8)
      .locator("small")
      .count(),
    0,
    "a project has no day to show",
  );
  const facts = (
    await page.locator("#ai-changes .ai-change small").allTextContents()
  ).join("\n");
  ok(facts.includes("Дата: 3 янв. 2027"), "readable date");
  ok(facts.includes("Дата: без даты"), "a cleared date is mentioned");
  ok(/Вид операции: Расход · Сумма: 1\s200,50\s₸/.test(facts), "words");
  ok(facts.includes("Счёт: Наличные"), "an account by its name");
  ok(/Шаги: 12\s500/.test(facts), "grouped thousands");
  ok(!/expense|cash|KZT|801/.test(facts), "no stored codes");
  // Two records and a project would go: one more question before that.
  const projects = () =>
    page.evaluate(() => window.testRuntime.snapshot().data.projects.length);
  const before = await projects();
  await page.getByRole("button", { name: "Применить изменения" }).click();
  await page.locator("#ai-loss-no").click();
  equal(await projects(), before, "nothing changes without the second yes");
  await page.getByRole("button", { name: "Применить изменения" }).click();
  await page.locator("#ai-loss-yes").click();
  await page.getByText("Сохранено · проверено в базе").waitFor();
  equal(await projects(), before - 1, "the project goes after the second yes");
  const saved = await page.evaluate(() =>
    window.testRuntime
      .snapshot()
      .data.tasks.find((task) => task.title === "Купить молоко"),
  );
  equal(saved.context, "Задачи без проекта", "a task without a project");
  equal(saved.done, false, "a new task is not done");

  // A useful refusal stays, a technical one becomes an advice.
  const failure = page.locator(".ai-message-error span");
  await ask(page, [
    upsert("financeLogs", {
      date: "2026-12-24",
      type: "expense",
      amount: 90000,
      currency: "KZT",
      category: "Транспорт",
      accountKey: "cash",
    }),
  ]);
  await failure.last().waitFor();
  ok(
    (await failure.last().textContent()).startsWith(
      "Недостаточно средств на счёте «Наличные»",
    ),
    "the reason of the account",
  );
  await ask(page, [upsert("foodLogs", { name: "Банан" })]);
  await page.getByText("В предложении ИИ не хватает данных.").last().waitFor();
  ok(
    !(await page.locator("#ai-messages").innerText()).includes("Error:"),
    "no technical prefix",
  );
  equal(errors.length, 0, errors.join("\n"));
  await page.close();

  const english = await open("en");
  await english.page.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    next.data.archiveCategories = ["Книги"];
    next.data.uiPreferences.databaseCollections = [
      {
        name: "Книги",
        kind: "book",
        ratingEnabled: true,
        ratingMax: 5,
        genres: [],
        statuses: [
          { id: "active", label: "Читаю", phase: "active" },
          { id: "status-9", label: "Отложено", phase: "planned" },
        ],
      },
    ];
    window.testRuntime.applyRemote(next);
  });
  const book = (name, status) =>
    upsert("archiveItems", {
      name,
      category: "Книги",
      date: "2026-12-24",
      status,
    });
  await ask(english.page, [
    upsert("tasks", { title: "Купить молоко", date: "2027-01-03" }),
    upsert("thoughts", {
      title: "Идея",
      body: "Свет",
      // The model is told to write it so.
      context: "Личное",
      date: "2026-12-24",
      pinned: true,
      topic: "Дом",
    }),
    remove("foodLogs", 801),
    book("Маяк", "active"),
    book("Остров", "status-9"),
  ]);
  await english.page.locator("#ai-changes .ai-change").first().waitFor();
  await english.page
    .locator("#ai-changes .ai-change strong")
    .first()
    .filter({ hasText: "Add · Tasks" })
    .waitFor();
  equal((await heads(english.page))[0], "Add · Tasks · Купить молоко", "en");
  const told = (index) =>
    english.page
      .locator("#ai-changes .ai-change")
      .nth(index)
      .locator("small")
      .first()
      .innerText();
  ok(!/Личное|Project/.test(await told(1)), "a thought has no project");
  ok((await told(3)).includes("Stage: Reading"), "a stage of the app");
  ok((await told(4)).includes("Stage: Отложено"), "a stage of one's own");
  const russian = await english.page.evaluate(() => {
    const walker = document.createTreeWalker(
        document.querySelector("#ai-changes"),
        NodeFilter.SHOW_TEXT,
      ),
      found = [];
    let node;
    while ((node = walker.nextNode()))
      if (
        /[А-Яа-яЁё]/.test(node.nodeValue) &&
        !node.parentElement.closest("[data-user-content]")
      )
        found.push(node.nodeValue);
    return found;
  });
  assert.deepEqual(russian, [], "the app's own words are translated");
  checks++;
  equal(english.errors.length, 0, english.errors.join("\n"));
  await english.page.close();
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

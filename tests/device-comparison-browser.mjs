// Two devices are compared by a person: a record is told in words, dates and
// sums of the interface. Keys, codes and stored marks say nothing to anyone.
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
const ok = (value, message) => {
  assert.ok(value, message);
  checks++;
};
// The person's own words in the language of the interface, so that any other
// language on the screen is a leftover of the app.
const own = {
  ru: ["Ремонт", "Плитка", "Созвон", "Свет на кухне", "Плов", "Маяк"],
  en: ["Kitchen", "Tiles", "Call", "Kitchen light", "Curry", "Lighthouse"],
};
const cover =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAOCAIAAAB7HQGFAAAAGklEQVR4nGNk+M+AHzAR0sBIIwUMo4pGFQEAy4YCDgR9GZkAAAAASUVORK5CYII=";

async function open(language, transport) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(
    "http://127.0.0.1:5180/tests/browser-harness.html?mobile=1&ux22=1",
  );
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate(
    async ({ language, transport, names, cover }) => {
      const { syncDifferences } =
        await import("/src/features/workspace/sync-review.js");
      const [project, task, call, thought, meal, book] = names,
        note = thought + "!",
        day = "2024-12-24",
        at = (time) => Date.parse(day + "T" + time),
        copy = (value) => JSON.parse(JSON.stringify(value)),
        start = copy(window.testRuntime.snapshot()),
        data = start.data;
      data.languageMode = language;
      const context = "Задачи без проекта";
      Object.assign(data, {
        projects: [
          ...data.projects.filter((row) => row.system),
          { id: 50, name: project, description: task, tone: "pine" },
        ],
        tasks: [
          {
            id: 1,
            title: task,
            context: project,
            date: "",
            createdDate: day,
            done: false,
            status: "active",
            workflowStatus: "active",
            priority: "high",
            repeat: { frequency: "weekly", until: "2025-01-31" },
          },
          {
            id: 2,
            title: call,
            context,
            date: day,
            createdDate: day,
            done: true,
            completedAt: at("10:00"),
          },
        ],
        events: [
          {
            id: 3,
            title: call,
            context,
            date: day,
            start: "13:30",
            end: "14:00",
            tone: "pine",
          },
        ],
        thoughts: [
          {
            id: 4,
            title: thought,
            body: thought,
            context: "Личное",
            date: day,
            titleAuto: true,
          },
        ],
        checkins: [
          { at: at("18:20"), mood: 4, energy: 3, stress: 2, tags: ["Работа"] },
        ],
        sleepLogs: [
          { date: day, hours: 7.5, quality: 4, manualOverride: true },
        ],
        foodLogs: [
          {
            id: 5,
            date: day,
            name: meal,
            calories: 1560.5,
            protein: 20,
            fat: 22.5,
            carbs: 60,
            mealType: "lunch",
            nutritionSource: "estimate",
            nutritionBasis: "portion",
            occurredAt: at("13:00"),
            loggedAt: at("13:05"),
            personalDate: true,
          },
        ],
        waterLogs: [{ id: 6, date: day, ml: 1300, occurredAt: at("09:10") }],
        workouts: [
          {
            id: 7,
            trainingKey: "w1",
            name: call,
            focus: call,
            date: day,
            time: "18:00",
            duration: 50,
            done: false,
            entries: [
              {
                exerciseKey: "e1",
                name: task,
                unit: "кг",
                value: null,
                plannedValue: 60,
                sets: 2,
                done: false,
              },
            ],
          },
        ],
        trainingGoals: [
          {
            id: 8,
            goalKey: "g1",
            name: project,
            kind: "result",
            calculation: "latest",
            exerciseKey: "e1",
            focus: task,
            unit: "кг",
            baseline: 50,
            current: 60,
            target: 80,
            from: day,
            until: "",
            history: [{ at: at("18:00"), value: 60 }],
          },
        ],
        archiveCategories: ["Книги"],
        archiveItems: [
          {
            id: 9,
            name: book,
            category: "Книги",
            kind: "book",
            date: day,
            status: "active",
            statusPhase: "active",
            rating: 4.5,
            ratingMax: 5,
            genres: [task],
            progress: { current: 120, total: 340 },
            attachments: [],
          },
        ],
        savedMeals: [
          { id: 10, name: meal, calories: 300, protein: 10, fat: 5, carbs: 50 },
        ],
        taskTemplates: [
          { id: 11, name: project, items: [{ title: task, duration: 30 }] },
        ],
        financeLogs: [
          {
            id: 12,
            date: day,
            type: "expense",
            amount: 12500,
            currency: "KZT",
            category: "Еда",
            note,
            accountKey: "cash",
            postedAt: 12,
          },
        ],
        exercises: [
          { id: 13, name: task, exerciseKey: "e1", unit: "мин", duration: 15 },
        ],
        stepLogs: [{ date: day, count: 8500, source: "manual" }],
        recoveryLogs: [{ id: 14, date: day, kind: call, duration: 20 }],
        weightLogs: [{ id: 15, date: day, kg: 70.5 }],
        illnessLogs: [{ id: 16, date: day, until: null, note: "" }],
        nutrientLogs: [
          {
            id: 17,
            date: day,
            name: meal,
            nutrientKey: "n1",
            amount: 500,
            unit: "мг",
          },
        ],
        foodTarget: 2000,
        nextId: 100,
      });
      Object.assign(data.uiPreferences, {
        financeLedgerVersion: 1,
        financeAccounts: [
          {
            key: "cash",
            name: project,
            currency: "KZT",
            from: day,
            opening: 0,
          },
        ],
        financeBudgets: [{ category: "Еда", currency: "KZT", limit: 60000 }],
      });
      window.testRuntime.applyRemote(start);
      const local = copy(window.testRuntime.snapshot()),
        incoming = copy(local),
        next = incoming.data;
      const first = (key, change) => Object.assign(next[key][0], change);
      next.projects[1].description = note;
      first("tasks", { date: day, time: "15:00" });
      next.tasks[1].completedAt = at("11:00");
      first("events", { end: "14:30", tone: "scarlet" });
      first("thoughts", { body: note });
      first("checkins", { mood: 5, note });
      first("sleepLogs", { hours: 8 });
      first("foodLogs", { calories: 600 });
      first("waterLogs", { ml: 500 });
      first("workouts", { done: true, effort: 4 });
      Object.assign(next.workouts[0].entries[0], {
        done: true,
        value: 62.5,
        setResults: [
          { value: 60, reps: 8, done: true },
          { value: 62.5, reps: 6, done: true },
        ],
      });
      first("trainingGoals", { target: 85 });
      first("archiveItems", { status: "done", statusPhase: "done" });
      first("savedMeals", { calories: 320 });
      first("taskTemplates", { items: [{ title: note, duration: 30 }] });
      first("financeLogs", { amount: 13000.5 });
      first("exercises", { description: note });
      first("stepLogs", { count: 10250 });
      first("recoveryLogs", { duration: 25 });
      first("weightLogs", { kg: 71 });
      first("illnessLogs", { until: "2024-12-26" });
      first("nutrientLogs", { amount: 1000 });
      next.foodTarget = 2600;
      next.financeCategories.find((row) => row.name === "Еда").color =
        "#123456";
      next.uiPreferences.databaseCollections = [
        {
          name: "Книги",
          kind: "book",
          ratingEnabled: true,
          ratingMax: 10,
          statuses: [
            { id: "planned", label: "Хочу", phase: "planned" },
            { id: "done", label: "Прочитано", phase: "done" },
          ],
          genres: [task],
        },
      ];
      next.uiPreferences.financeAccounts[0].name = call;
      next.uiPreferences.financeBudgets[0].limit = 75000;
      const differs = (collection, uid, field, kept, alternative, title) => ({
        id: collection + field,
        collection,
        uid,
        field,
        title: title || collection,
        kept,
        alternative,
      });
      const conflicts =
        transport === "file"
          ? []
          : [
              differs("tasks", 1, "date", day, "2024-12-25", task),
              differs("tasks", 1, "_deleted", true, false, task),
              differs("tasks", 1, "completedAt", at("19:00"), null, task),
              differs("archiveItems", 9, "_cover", cover, null, book),
              differs("stepLogs", `natural-stepLogs-"${day}"`, "count", 9, 8),
              differs(
                "checkins",
                `natural-checkins-${at("18:20")}`,
                "mood",
                5,
                4,
              ),
              differs(
                "@financeAccounts",
                "cash",
                "value",
                next.uiPreferences.financeAccounts[0],
                local.data.uiPreferences.financeAccounts[0],
              ),
              differs("@settings", "foodTarget", "value", 2600, 2000),
            ];
      const changes = syncDifferences(local, incoming, conflicts);
      window.dispatchEvent(
        new CustomEvent("life-os:lan-status", {
          detail: {
            mode: transport === "file" ? "off" : "client",
            hostName: "Orvim · ПК",
            conflicts,
            openFileReview: true,
            review: {
              changes,
              transport,
              hostName:
                transport === "file"
                  ? "Файл с другого устройства"
                  : "Orvim · ПК",
            },
          },
        }),
      );
    },
    { language, transport, names: own[language], cover },
  );
  await page
    .locator("#sync-review-dialog .sync-review-object")
    .first()
    .waitFor();
  // The translator works after the paint.
  await page.waitForTimeout(150);
  return { page, errors };
}
const plain = (text) =>
  text.replaceAll("\u00a0", " ").replaceAll("\u202f", " ");

for (const [language, foreign, expected] of [
  [
    "ru",
    // Codes of money and the name of the app are written the same everywhere.
    /(?!\b(?:Orvim|KZT)\b)\b[A-Za-z]{2,}/,
    {
      "Задачи · Плитка": ["Дата: Без даты", "Время: 15:00", "Этап: В работе"],
      "Расписание · Созвон": ["Окончание: 14:30", "Цвет: Алый"],
      "Самочувствие · 24 дек. 2024, 18:20": ["Настроение: 5 из 5"],
      "Сон · 24 дек. 2024": ["Часы сна: 7,5 ч", "Часы сна: 8 ч"],
      "Питание · Плов": ["Калории: 1 560,5 ккал", "Приём пищи: Обед"],
      "Вода · 1 300 мл · 24 дек. 2024": ["Вода: 500 мл"],
      "Тренировки · Созвон": [
        "Плитка · план 60 кг × 2 · сделано 60 кг × 8, 62,5 кг × 6",
      ],
      "Цели · Ремонт": ["Цель: 85 кг", "Как считать прогресс: За один подход"],
      "База данных · Маяк": ["Статус: Прочитано", "Прогресс: 120 из 340"],
      "Финансы · 12 500 ₸ · 24 дек. 2024": [
        "Сумма: 13 000,50 ₸",
        "Счёт: Созвон",
        "Операция: Расход",
      ],
      "Витамины и минералы · Плов": ["Количество: 1 000 мг"],
      "Настройки · Дневная цель калорий": ["2 600 ккал в день"],
      "Коллекции · Книги": ["Статусы: Хочу, Прочитано", "Оценка: До 10"],
      "Счета · Ремонт": ["Название: Созвон", "Валюта: KZT"],
      "Бюджеты · Еда": ["Лимит на месяц: 75 000 ₸"],
    },
  ],
  [
    "en",
    /[А-Яа-яЁё]/,
    {
      "Tasks · Tiles": ["Date: No date", "Time: 3:00 PM", "Stage: In progress"],
      "Schedule · Call": ["End: 2:30 PM", "Color: Scarlet"],
      "Wellbeing · Dec 24, 2024, 6:20 PM": ["Mood: 5 of 5"],
      "Sleep · Dec 24, 2024": ["Hours of sleep: 7.5 h", "Hours of sleep: 8 h"],
      "Food · Curry": ["Calories: 1,560.5", "Meal: Lunch"],
      "Water · 1,300 ml · Dec 24, 2024": ["Water: 500 ml"],
      "Training · Call": [
        "Tiles · plan 132.3 lb × 2 · done 132.3 lb × 8, 137.8 lb × 6",
      ],
      "Goals · Kitchen": ["Goal: 187.4 lb", "How progress is counted: Per set"],
      "Database · Lighthouse": ["Status: Read", "Progress: 120 of 340"],
      "Finances · ₸12,500 · Dec 24, 2024": [
        "Amount: ₸13,000.50",
        "Account: Call",
        "Transaction: Expense",
      ],
      "Vitamins and minerals · Curry": ["Amount: 1,000 mg"],
      "Settings · Daily calorie goal": ["2,600 calories per day"],
      "Collections · Books": ["Statuses: Want to, Read", "Rating: Up to 10"],
      "Accounts · Kitchen": ["Name: Call", "Currency: KZT"],
      "Budgets · Food": ["Monthly limit: ₸75,000"],
    },
  ],
]) {
  const { page, errors } = await open(language, "file");
  const records = await page
    .locator(".sync-review-object")
    .evaluateAll((nodes) =>
      nodes.map((node) => ({
        heading: node.querySelector("h3").textContent,
        text: node.innerText,
        different: [...node.querySelectorAll(".sync-review-version")].map(
          (version) =>
            [...version.querySelectorAll(".is-different span")].map(
              (label) => label.textContent,
            ),
        ),
        first: [...node.querySelectorAll(".sync-review-version")].every(
          (version) => version.firstElementChild.matches(".is-different"),
        ),
      })),
    );
  equal(records.length, 26, language + ": every section is compared");
  const whole = plain(records.map((row) => row.text).join("\n"));
  equal(whole.match(foreign)?.[0], undefined, language + ": one language");
  for (const [raw, pattern] of [
    ["stored date", /\d{4}-\d{2}-\d{2}/],
    ["moment in milliseconds", /\d{12,}/],
    ["code of data", /[{}[\]"]/],
    ["field of the storage", /\b[a-z]+[A-Z]\w*/],
    ["color code", /#[0-9a-f]{6}/i],
  ])
    equal(whole.match(pattern)?.[0], undefined, `${language}: ${raw}`);
  const marked = records.filter((row) => row.different[0].length);
  equal(marked.length, 25, language + ": what differs is marked");
  ok(
    marked.every(
      (row) =>
        row.first && String(row.different[0]) === String(row.different[1]),
    ),
    language + ": the same lines differ on both sides and stand first",
  );
  const same = records.find((row) => !row.different[0].length);
  ok(
    same.text.includes(
      language === "ru"
        ? "Содержание одинаковое. Отличаются только служебные отметки программы."
        : "The contents are the same. Only the app’s internal marks differ.",
    ),
    language + ": a record that reads the same says why it is here",
  );
  const change = language === "ru" ? "Изменение · " : "Change · ";
  for (const [heading, lines] of Object.entries(expected)) {
    const record = records.find(
      (row) => plain(row.heading) === change + heading,
    );
    ok(record, `${language}: "${heading}" is shown by its name`);
    for (const line of lines)
      ok(
        plain(record.text).includes(line),
        `${language}: "${line}" in\n${record.text}`,
      );
  }
  ok(
    await page
      .locator("#sync-review-dialog .dialog")
      .evaluate((node) => node.scrollWidth <= node.clientWidth),
    language + ": the window fits a phone",
  );
  equal(errors, [], language + ": no errors");
  await page.close();
}

// Values to choose between after an exchange over the network.
for (const [language, source, expected] of [
  [
    "ru",
    "Источник: Orvim · ПК",
    [
      ["Задачи · Плитка · Дата", "24 дек. 2024", "25 дек. 2024"],
      ["Задачи · Плитка · Удаление", "Запись удалена", "Запись сохранена"],
      [
        "Задачи · Плитка · Служебная отметка",
        "24 дек. 2024, 19:00",
        "Не задано",
      ],
      ["База данных · Маяк · Обложка", "", "Без обложки"],
      ["Шаги · 24 дек. 2024 · Шаги", "9", "8"],
      ["Самочувствие · 24 дек. 2024, 18:20 · Настроение", "5 из 5", "4 из 5"],
      [
        "Счета · Созвон",
        "Название: Созвон · Валюта: KZT · Учёт с даты: 24 дек. 2024",
        "Название: Ремонт · Валюта: KZT · Учёт с даты: 24 дек. 2024",
      ],
      ["Дневная цель калорий", "2 600 ккал в день", "2 000 ккал в день"],
    ],
  ],
  [
    "en",
    "Source: Orvim · PC",
    [
      ["Tasks · Tiles · Date", "Dec 24, 2024", "Dec 25, 2024"],
      ["Tasks · Tiles · Deletion", "Entry deleted", "Entry kept"],
      ["Tasks · Tiles · Internal mark", "Dec 24, 2024, 7:00 PM", "No value"],
      ["Database · Lighthouse · Cover", "", "No cover"],
      ["Steps · Dec 24, 2024 · Steps", "9", "8"],
      ["Wellbeing · Dec 24, 2024, 6:20 PM · Mood", "5 of 5", "4 of 5"],
      [
        "Accounts · Call",
        "Name: Call · Currency: KZT · Track from date: Dec 24, 2024",
        "Name: Kitchen · Currency: KZT · Track from date: Dec 24, 2024",
      ],
      [
        "Daily calorie goal",
        "2,600 calories per day",
        "2,000 calories per day",
      ],
    ],
  ],
]) {
  const { page, errors } = await open(language, "lan");
  equal(
    [
      ...new Set(
        await page.locator(".sync-review-object > small").allTextContents(),
      ),
    ],
    [source],
    language + ": the device is called in the language of the interface",
  );
  equal(
    await page
      .locator("#lan-settings .lan-conflict")
      .evaluateAll((nodes) =>
        nodes.map((node) => [
          node
            .querySelector("strong")
            .textContent.replace(/[\u00a0\u202f]/g, " "),
          ...[...node.querySelectorAll(".lan-conflict-choice")].map((choice) =>
            choice.firstElementChild.textContent.replace(
              /[\u00a0\u202f]/g,
              " ",
            ),
          ),
        ]),
      ),
    expected,
    language + ": both values are told in words",
  );
  equal(
    await page.locator("#lan-settings img.sync-review-cover").count(),
    1,
    language + ": a cover is chosen by its picture",
  );
  equal(errors, [], language + ": no errors");
  await page.close();
}
await browser.close();
console.log(`Comparison of devices: ${checks} checks passed.`);

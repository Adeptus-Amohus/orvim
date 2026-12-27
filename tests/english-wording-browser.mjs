import { chromium } from "playwright";
import assert from "node:assert/strict";

// The app's own words follow the language also where the translator does not
// reach: field values, ready prompts, questions. Opening one window never
// rewords another one.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
const long = "Открытые полки вместо верхних шкафов на кухне и в коридоре";

async function open(viewport, language, books) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate(
    ({ lang, count, title }) => {
      const snapshot = JSON.parse(
          JSON.stringify(window.testRuntime.snapshot()),
        ),
        data = snapshot.data,
        day = new Date().toLocaleDateString("en-CA"),
        project = data.projects.find((row) => row.system !== "unassigned");
      data.languageMode = lang;
      data.selectedProjectId = project.id;
      data.archiveCategories = ["Книги", "Фильмы"];
      data.selectedArchiveCategory = "Книги";
      data.archiveItems = Array.from({ length: count }, (_, index) => ({
        id: 900 + index,
        name: "№ " + index,
        category: "Книги",
        status: "Хочу",
        date: day,
      }));
      data.thoughts = [{ id: 950, title, body: "", context: "", date: day }];
      data.workouts = [
        {
          id: 960,
          trainingKey: "wording",
          name: "Ноги",
          focus: "Ноги",
          date: day,
          time: "18:00",
          duration: 50,
          done: false,
          entries: [],
        },
      ];
      data.nextId = 1000;
      window.testRuntime.applyRemote(snapshot);
    },
    { lang: language, count: books, title: long },
  );
  return page;
}
const goTo = (page, name) =>
  page.locator(`[data-page="${name}"]:visible`).first().click();
const stageNames = (page) =>
  page
    .locator('.workflow-row input:not([type="color"]):not([type="checkbox"])')
    .evaluateAll((nodes) => nodes.map((node) => node.value));
const storedStages = (page) =>
  page.evaluate(() => {
    const { projects, selectedProjectId } = window.testRuntime.snapshot().data;
    return projects
      .find((row) => row.id === selectedProjectId)
      .workflow?.statuses.map((row) => row.label);
  });
const middle = (locator) =>
  locator.evaluate((node) => {
    const box = node.getBoundingClientRect();
    return (box.top + box.bottom) / 2;
  });

// Stages of a saved collection: the app's own are shown in the language of the
// interface, one's own stays, and the record keeps the words it had.
const kept = ["Хочу", "Смотрю", "Просмотрено", "Отложено"];
const withStages = (page) =>
  page.evaluate((labels) => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      phases = ["planned", "active", "done", "planned"];
    data.uiPreferences.databaseCollections = [
      {
        name: "Фильмы",
        kind: "film",
        ratingEnabled: true,
        ratingMax: 5,
        genres: [],
        statuses: labels.map((label, index) => ({
          id: ["planned", "active", "done", "status-77"][index],
          label,
          phase: phases[index],
        })),
      },
    ];
    data.selectedArchiveCategory = "Фильмы";
    data.archiveItems = [
      {
        id: 970,
        name: "Паразиты",
        category: "Фильмы",
        kind: "film",
        status: "active",
        statusPhase: "active",
        date: new Date().toLocaleDateString("en-CA"),
      },
    ];
    window.testRuntime.applyRemote(snapshot);
  }, kept);
const collectionLabels = (page) =>
  page.evaluate(() =>
    window.testRuntime
      .snapshot()
      .data.uiPreferences.databaseCollections.map((row) =>
        row.statuses.map((status) => status.label),
      ),
  );
async function collectionStages(page, shown, all) {
  await withStages(page);
  await goTo(page, "archive");
  const names = (selector) => page.locator(selector).allTextContents();
  assert.deepEqual(await names("#archive-items .db-status option"), shown);
  assert.deepEqual(await names("#db-status-filter option"), [all, ...shown]);
  await page.locator("#archive-category-title").click();
  const fields = page.locator("#collection-status-rows input"),
    submit = page.locator("#archive-category-form [type=submit]");
  assert.deepEqual(
    await fields.evaluateAll((nodes) => nodes.map((node) => node.value)),
    shown,
  );
  await fields.first().fill("Another");
  await fields.first().fill(shown[0]);
  await submit.click();
  assert.deepEqual(await collectionLabels(page), [kept]);
  // Two stages must not look the same.
  await page.locator("#archive-category-title").click();
  await fields.last().fill(shown[2]);
  await submit.click();
  await page.locator("#collection-settings-error:visible").waitFor();
  await fields.last().fill("Later");
  await submit.click();
  assert.deepEqual(await collectionLabels(page), [
    [...kept.slice(0, 3), "Later"],
  ]);
}
// The history of a day goes from morning to evening, each time in its half.
async function dayHistory(page, times) {
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      day = new Date().toLocaleDateString("en-CA"),
      at = (time) => new Date(day + "T" + time + ":00").getTime();
    data.sleepLogs = [];
    data.events = [];
    data.workouts[0].time = "10:00";
    data.foodLogs = [
      {
        id: 980,
        date: day,
        name: "Ужин",
        calories: 500,
        loggedAt: at("18:20"),
      },
      { id: 981, date: day, name: "Чай", calories: 40, loggedAt: at("00:30") },
    ];
    // A mark of this very hour, or the button would ask for a new one.
    data.checkins = [{ at: Date.now(), mood: 4, energy: 4, stress: 2 }];
    window.testRuntime.applyRemote(snapshot);
  });
  await goTo(page, "life");
  await page.locator("#life-checkin-open").click();
  const rows = page.locator(".experience-day-row:not(.life-checkin-entry)");
  assert.deepEqual(
    (await rows.locator("time").allTextContents()).map((text) =>
      text.replaceAll("\u00a0", " "),
    ),
    times,
  );
  const gaps = await rows.evaluateAll((nodes) =>
    nodes.map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node.querySelector("time"));
      return (
        node.querySelector("strong").getBoundingClientRect().left -
        range.getBoundingClientRect().right
      );
    }),
  );
  assert.ok(Math.min(...gaps) >= 10, "The time and the name do not touch");
}

async function deletionQuestion(page) {
  await goTo(page, "archive");
  await page.locator("#archive-category-title").click();
  await page.locator(".collection-delete-from-editor").click();
  const dialog = page.locator("#collection-delete-dialog"),
    text = (await dialog.locator("p").innerText()).trim(),
    button = (await dialog.locator(".button-danger").innerText()).trim();
  await dialog.locator(".close").click();
  return [text, button];
}

async function english() {
  const page = await open({ width: 1280, height: 800 }, "en", 2);
  await goTo(page, "projects");
  await page.locator("#project-workflow-open").click();
  assert.deepEqual(await stageNames(page), [
    "Planned",
    "In progress",
    "Done",
    "Not set",
    "High",
    "Medium",
    "Low",
  ]);
  // Typing the shown word again is not a change of the name.
  const name = page.locator(".workflow-row input").first();
  await name.fill("Later");
  await name.fill("Planned");
  await page.locator("#project-workflow-dialog [type=submit]").click();
  assert.deepEqual(await storedStages(page), ["План", "В работе", "Готово"]);
  await page.locator("#project-workflow-open").click();
  await page.locator(".workflow-row input").first().fill("Later");
  await page.locator("#project-workflow-dialog [type=submit]").click();
  assert.deepEqual(await storedStages(page), ["Later", "В работе", "Готово"]);

  assert.deepEqual(await deletionQuestion(page), [
    "The collection “Books” and its 2 entries will be deleted. You can undo this.",
    "Delete",
  ]);
  // A collection of one's own keeps its name, also a Russian one.
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    snapshot.data.archiveCategories.push("Рецепты");
    snapshot.data.selectedArchiveCategory = "Рецепты";
    window.testRuntime.applyRemote(snapshot);
  });
  assert.match(
    await page.locator("#archive-category-title").innerText(),
    /Рецепты/,
  );
  await page.locator("#archive-category-title").click();
  assert.equal(
    await page.locator("#archive-category-name").inputValue(),
    "Рецепты",
  );
  await page.keyboard.press("Escape");
  await collectionStages(
    page,
    ["Want to", "Watching", "Watched", "Отложено"],
    "All statuses",
  );
  await dayHistory(page, ["12:30 AM", "10:00 AM", "6:20 PM"]);

  await page
    .locator('button[aria-label="AI assistant"]:visible')
    .first()
    .click();
  for (const prompt of await page.locator("[data-ai-prompt]").all()) {
    await prompt.evaluate((node) => node.click());
    const typed = await page.locator("#ai-prompt").inputValue();
    assert.match(
      typed,
      /^[ -~]{20,}$/,
      "The ready prompt is English: " + typed,
    );
  }
  await page.keyboard.press("Escape");
  await page.close();
}

async function russian() {
  for (const [count, words] of [
    [0, "Коллекция «Книги» будет удалена. Удаление можно отменить."],
    [
      1,
      "Коллекция «Книги» будет удалена вместе с 1 записью. Удаление можно отменить.",
    ],
    [
      5,
      "Коллекция «Книги» будет удалена вместе с 5 записями. Удаление можно отменить.",
    ],
  ]) {
    const page = await open({ width: 1280, height: 800 }, "ru", count);
    assert.deepEqual(await deletionQuestion(page), [words, "Удалить"]);
    if (!count) {
      await collectionStages(page, kept, "Все статусы");
      await dayHistory(page, ["00:30", "10:00", "18:20"]);
    }
    await page.close();
  }
}

async function layout(viewport) {
  const page = await open(viewport, "en", 1);
  // A long title is read from its beginning.
  await goTo(page, "thoughts");
  await page.locator(".thought-feed-note:visible").first().click();
  await page.locator(".thought-convert summary").click();
  await page.locator('[data-thought-action="project"]').click();
  assert.equal(
    await page
      .locator("#thought-feed-target-title")
      .evaluate((node) => node.scrollLeft),
    0,
  );

  await goTo(page, "home");
  await page.locator("#home-illness").click();
  await page.locator("#illness-start-now").click();
  await page.keyboard.press("Escape");
  assert.equal(
    (await page.locator(".health-clock-caption").innerText()).trim(),
    "Recovery",
  );
  await goTo(page, "life");
  await page.locator('[data-life-tab="training"]:visible').first().click();
  // The mark, the name and the menu stay on one line during an illness.
  const row = page.locator(".training-workout-row").first(),
    line = await middle(row.locator(".training-workout-name"));
  for (const part of [".task-check", "button:last-child"])
    assert.ok(
      Math.abs((await middle(row.locator(part).first())) - line) < 8,
      `${part} is on the line of the name at ${viewport.width}`,
    );
  assert.ok((await middle(row.locator(".illness-note"))) > line + 20);
  await page.locator(".training-scope").click();
  const [month, scope] = [
    await middle(
      page.locator(".training-day-navigation .control-trigger:visible"),
    ),
    await middle(page.locator(".training-scope")),
  ];
  assert.ok(
    Math.abs(month - scope) < 2,
    `The month and the day button share a line at ${viewport.width}`,
  );
  await page.close();
}

try {
  await Promise.all([
    english(),
    russian(),
    layout({ width: 390, height: 844 }),
    layout({ width: 1280, height: 800 }),
  ]);
  assert.deepEqual(errors, []);
  console.log("english-wording-browser: ok");
} finally {
  await browser.close();
}

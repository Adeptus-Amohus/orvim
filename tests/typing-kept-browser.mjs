// What is being typed or pressed is never taken away: the weight of a set, the
// name of a new entry. And a task can be dragged into the schedule a second time.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.UI_TEST_URL || "http://127.0.0.1:5180";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
let checks = 0;
const ok = (value, message) => {
  assert.ok(value, message);
  checks++;
};
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await context.newPage();
page.setDefaultTimeout(8000);
page.on("pageerror", (error) => errors.push(error.message));
await page.goto(origin + "/tests/browser-harness.html");
await page.waitForFunction(() => Boolean(window.testRuntime));
await page.addStyleTag({ content: "* { transition: none !important; }" });
await page.evaluate(() => {
  const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
    { data } = snapshot,
    date = window.testDay;
  data.tasks.push({
    id: 901,
    title: "Очень длинное название задачи для переноса",
    context: "Проверка",
    date,
    done: false,
  });
  data.workouts = [
    {
      id: 903,
      trainingKey: "typed",
      name: "Силовая",
      focus: "Силовая",
      date,
      time: "08:00",
      duration: 45,
      done: false,
      result: "",
      goalKeys: [],
      entries: [
        {
          exerciseKey: "squat",
          name: "Приседания",
          unit: "кг",
          plannedValue: 60,
          sets: 2,
          value: null,
          done: false,
        },
      ],
    },
  ];
  data.events.push({
    id: 904,
    workoutId: 903,
    title: "Силовая",
    date,
    start: "08:00",
    end: "08:45",
    context: "Личное",
    tone: "pine",
    done: false,
  });
  data.archiveCategories = ["Фильмы"];
  data.selectedArchiveCategory = "Фильмы";
  data.nextId = 1000;
  window.testRuntime.applyRemote(snapshot);
});
const data = (key) =>
  page.evaluate(
    (key) =>
      JSON.parse(JSON.stringify(window.testRuntime.snapshot().data[key])),
    key,
  );
const go = async (name) => {
  await page.locator(`[data-page="${name}"]:visible`).first().click();
  await page.waitForTimeout(200);
};
const press = async (node) => {
  await node.scrollIntoViewIfNeeded();
  const box = await node.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(40);
  await page.mouse.up();
  await page.waitForTimeout(120);
};

// A workout: weight, repetitions and the tick one after another.
await go("home");
await page.locator(".training-home-results:visible").first().click();
const sets = page.locator("#training-results-dialog .training-set-row");
await press(
  page.locator("#training-results-dialog .training-set-details summary"),
);
await press(sets.nth(0).locator("input").nth(0));
await page.keyboard.type("62.5");
await press(sets.nth(0).locator("input").nth(1));
await page.keyboard.type("8");
await press(sets.nth(0).locator("button"));
const [first] = (await data("workouts"))[0].entries[0].setResults;
ok(
  first.value === 62.5 && first.reps === 8 && first.done,
  "Weight, repetitions and the tick of a set are written without a pause",
);
await page.locator("#training-results-dialog .close").click();
if (await page.locator("#unsaved-changes").isVisible())
  await page.locator("#unsaved-changes .button-danger").click();

// The same task twice: the first way selects some of its name.
const drag = async (x, y) => {
  const title = page
      .locator("#today-tasks,.task-list")
      .getByText("Очень длинное название")
      .first(),
    box = await title.boundingBox();
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let step = 1; step <= 12; step++)
    await page.mouse.move(
      box.x + 20 + ((x - box.x) * step) / 12,
      box.y + ((y - box.y) * step) / 12,
    );
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(200);
};
await go("home");
await drag(5, 5);
ok(
  (await data("tasks")).some((row) => row.id === 901),
  "A task let go beside the schedule stays a task",
);
const day = await page.locator("#events").boundingBox();
const view = await page.evaluate(() => innerHeight);
await drag(
  day.x + day.width / 2,
  Math.min(view, day.y + day.height) / 2 + Math.max(day.y, 0) / 2,
);
ok(
  !(await data("tasks")).some((row) => row.id === 901),
  "The second attempt moves the task into the schedule",
);

// A new entry of the collection: a space does not press "×".
await go("archive");
await page.locator("#archive-item-add").click();
await page.waitForTimeout(200);
await page.keyboard.type("Дюна часть");
ok(
  (await page.locator("#archive-item-name").inputValue()) === "Дюна часть",
  "The name of a new entry is typed at once",
);
await page.reload();
ok(errors.length === 0, errors.join("\n"));
await browser.close();
console.log(`Typing kept: ${checks} checks`);

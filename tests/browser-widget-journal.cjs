const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  });
  try {
    const page = await browser.newPage({
        viewport: { width: 390, height: 844 },
      }),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      "http://127.0.0.1:5180/tests/browser-harness.html?mobile=1",
    );
    await page.waitForFunction(() => !!window.testRuntime);
    const result = await page.evaluate(() => {
      const before = structuredClone(testRuntime.snapshot());
      const date = new Date().toLocaleDateString("en-CA");
      const commands = [
        {
          key: "thought-one",
          action: "thought",
          text: "Первая строка\nПодробности",
          date,
          at: Date.now(),
        },
        {
          key: "task-one",
          action: "task",
          text: "Задача из виджета",
          date,
          time: "19:30",
        },
        {
          key: "food-one",
          action: "food",
          text: "Омлет",
          date,
          at: Date.now(),
          calories: 270,
          protein: 18.5,
          fat: 12,
          carbs: 22,
          estimated: true,
        },
        {
          key: "check-one",
          action: "complete",
          targetOperation: "task-one",
          kind: "task",
          done: true,
          date,
        },
      ];
      const accepted = testRuntime.importWidgetCommands(commands);
      const once = structuredClone(testRuntime.snapshot());
      const twice = testRuntime.importWidgetCommands(commands);
      const after = testRuntime.snapshot();
      return {
        before: before.data,
        once: once.data,
        after: after.data,
        accepted,
        twice,
      };
    });
    assert.equal(result.accepted.length, 4);
    assert.equal(
      result.after.thoughts.length,
      result.before.thoughts.length + 1,
    );
    assert.equal(
      result.after.thoughts.at(-1).body,
      "Первая строка\nПодробности",
    );
    // A widget task with a clock time lands in the schedule as an event, and
    // the later "complete" command that still says kind "task" finds it.
    const widgetTask = result.after.events.find(
      (t) => t.title === "Задача из виджета",
    );
    assert.equal(widgetTask.done, true);
    assert.equal(widgetTask.start, "19:30");
    assert.equal(widgetTask.end, "20:00");
    assert.ok(!result.after.tasks.some((t) => t.title === "Задача из виджета"));
    assert.equal(result.after.foodLogs.at(-1).calories, 270);
    assert.equal(result.after.foodLogs.at(-1).nutritionSource, "estimate");
    assert.equal(result.after.foodLogs.at(-1).protein, 18.5);
    assert.equal(result.after.foodLogs.at(-1).fat, 12);
    assert.equal(result.after.foodLogs.at(-1).carbs, 22);
    const invalid = await page.evaluate(() =>
      testRuntime.importWidgetCommands([
        {
          key: "invalid-macros",
          action: "food",
          text: "Invalid",
          calories: 100,
          protein: "a",
        },
        {
          key: "negative-macros",
          action: "food",
          text: "Invalid",
          calories: 100,
          fat: -2,
        },
      ]),
    );
    assert.deepEqual(invalid, []);
    // More protein than the database takes would stop the saving of everything.
    const heavy = await page.evaluate(() => {
      const before = structuredClone(testRuntime.snapshot());
      testRuntime.importWidgetCommands([
        {
          key: "heavy-macros",
          action: "food",
          text: "Лишний ноль",
          calories: 900,
          protein: 1500,
          fat: 10,
          carbs: 90,
        },
      ]);
      const meal = testRuntime
        .snapshot()
        .data.foodLogs.find((row) => row.name === "Лишний ноль");
      testRuntime.applyRemote(before);
      return meal && [meal.protein, meal.fat, meal.carbs];
    });
    assert.deepEqual(heavy, [1000, 10, 90]);
    // The end of a long task is not lost: neither when it is written in the
    // widget nor when only its time is changed there.
    const long = await page.evaluate(() => {
      const before = structuredClone(testRuntime.snapshot()),
        text = "Очень длинное дело ".repeat(14).trim(),
        read = (id) => {
          const data = testRuntime.snapshot().data;
          // The next command changes the same record.
          return structuredClone(
            [...data.tasks, ...data.events].find((row) => row.id === id),
          );
        },
        date = new Date().toLocaleDateString("en-CA");
      const next = structuredClone(before);
      next.data.tasks.push({
        id: 990001,
        title: text,
        description: "",
        context: "Проверка",
        date,
        done: false,
      });
      testRuntime.applyRemote(next);
      testRuntime.importWidgetCommands([
        { key: "long-new", action: "task", text, date },
        {
          key: "long-edit",
          action: "edit",
          kind: "task",
          id: 990001,
          text: text.slice(0, 180),
          date,
          time: "09:00",
          duration: 30,
        },
      ]);
      const written = testRuntime
          .snapshot()
          .data.tasks.find((row) => row.description === text),
        moved = read(990001);
      testRuntime.importWidgetCommands([
        {
          key: "long-renamed",
          action: "edit",
          kind: "event",
          id: 990001,
          text: "Коротко",
          date,
          time: "09:00",
          duration: 30,
        },
      ]);
      const result = {
        length: text.length,
        title: written?.title.length,
        kept: moved.title === text,
        time: moved.start,
        renamed: read(990001).title,
      };
      testRuntime.applyRemote(before);
      return result;
    });
    assert.ok(long.length > 180);
    assert.deepEqual(
      [long.title, long.kept, long.time, long.renamed],
      [180, true, "09:00", "Коротко"],
    );
    assert.equal(result.twice.length, 4);
    assert.deepEqual(result.once.tasks, result.after.tasks);
    assert.deepEqual(result.once.foodLogs, result.after.foodLogs);
    const edited = await page.evaluate(() => {
      const command = {
        key: "edit-one",
        action: "edit",
        kind: "task",
        targetOperation: "task-one",
        text: "Перенесённая задача",
        date: "2026-12-01",
        time: "21:15",
        duration: 75,
      };
      const count = testRuntime.snapshot().data.tasks.length;
      const first = testRuntime.importWidgetCommands([command]);
      testRuntime.importWidgetCommands([command]);
      return {
        first,
        count,
        after: testRuntime.snapshot().data.tasks,
        events: testRuntime.snapshot().data.events,
      };
    });
    assert.deepEqual(edited.first, ["edit-one"]);
    assert.equal(edited.after.length, edited.count);
    // Already in the schedule, so the edit moves the event and keeps one record.
    const updated = edited.events.find(
      (row) => row.title === "Перенесённая задача",
    );
    assert.equal(updated.date, "2026-12-01");
    assert.equal(updated.start, "21:15");
    assert.equal(updated.end, "22:30");
    assert.equal(updated.duration, 75);
    assert.equal(
      edited.events.filter((row) => row.title === "Перенесённая задача").length,
      1,
    );
    const later = await page.evaluate(() => {
      const date = new Date().toLocaleDateString("en-CA");
      testRuntime.importWidgetCommands([
        {
          key: "task-two",
          action: "task",
          text: "Виджет: позже со временем",
          date,
        },
      ]);
      const before = testRuntime
        .snapshot()
        .data.tasks.some((row) => row.title === "Виджет: позже со временем");
      testRuntime.importWidgetCommands([
        {
          key: "edit-two",
          action: "edit",
          kind: "task",
          targetOperation: "task-two",
          text: "Виджет: позже со временем",
          date,
          time: "08:00",
          duration: 30,
        },
      ]);
      const data = testRuntime.snapshot().data;
      return {
        before,
        inTasks: data.tasks.some(
          (row) => row.title === "Виджет: позже со временем",
        ),
        event: data.events.find(
          (row) => row.title === "Виджет: позже со временем",
        ),
      };
    });
    assert.equal(later.before, true);
    assert.equal(later.inTasks, false);
    assert.equal(later.event.start, "08:00");
    // A task may be renamed and moved to another day and still have no time.
    // An event the widget did not know about yet keeps its own time.
    const untimed = await page.evaluate(() => {
      const date = new Date().toLocaleDateString("en-CA"),
        edit = (key, target, text, time) => ({
          key,
          action: "edit",
          kind: "task",
          targetOperation: target,
          text,
          date: "2026-12-03",
          time,
          duration: 45,
        });
      const accepted = testRuntime.importWidgetCommands([
        { key: "task-three", action: "task", text: "Без времени", date },
        edit("edit-three", "task-three", "Без времени, иначе", ""),
        edit("edit-four", "task-two", "Уже событие", ""),
        edit("edit-bad", "task-three", "Не время", "9:00"),
      ]);
      const { tasks, events } = testRuntime.snapshot().data;
      return {
        accepted,
        task: tasks.find((row) => row.title === "Без времени, иначе"),
        event: events.find((row) => row.title === "Уже событие"),
      };
    });
    assert.deepEqual(untimed.accepted, [
      "task-three",
      "edit-three",
      "edit-four",
    ]);
    assert.deepEqual(
      [untimed.task.date, untimed.task.time, untimed.task.duration],
      ["2026-12-03", "", 30],
    );
    assert.deepEqual(
      [untimed.event.date, untimed.event.start, untimed.event.end],
      ["2026-12-03", "08:00", "08:30"],
    );
    // Data saved by older builds: a timed task moves into the schedule on load.
    const migrated = await page.evaluate(() => {
      const snap = testRuntime.snapshot();
      snap.data.tasks.push({
        id: 987654,
        title: "Старая задача со временем",
        context: "Задачи без проекта",
        date: "2026-12-05",
        time: "23:50",
        duration: 30,
        done: false,
      });
      // Created by an older widget build: its receipt marks it as widget data.
      snap.data.uiPreferences.widgetReceipts.push({
        key: "old-task",
        id: 987654,
      });
      snap.data.tasks.push({
        id: 987655,
        title: "Задача с временем из приложения",
        context: "Задачи без проекта",
        date: "2026-12-05",
        time: "10:00",
        done: false,
      });
      testRuntime.applyRemote(snap);
      const data = testRuntime.snapshot().data;
      return {
        inTasks: data.tasks.some((row) => row.id === 987654),
        event: data.events.find((row) => row.id === 987654),
        appTaskStays: data.tasks.some((row) => row.id === 987655),
      };
    });
    assert.equal(migrated.inTasks, false);
    assert.equal(migrated.event.start, "23:50");
    assert.equal(migrated.event.end, "24:00");
    assert.equal("time" in migrated.event, false);
    assert.equal(migrated.appTaskStays, true);
    // The saved receipt survives a reload and stops journal re-delivery from duplicating a record.
    await page.waitForTimeout(150);
    await page.reload();
    await page.waitForFunction(() => !!window.testRuntime);
    const count = await page.evaluate(() => {
      testRuntime.importWidgetCommands([
        {
          key: "thought-one",
          action: "thought",
          text: "Первая строка\nПодробности",
        },
      ]);
      return testRuntime
        .snapshot()
        .data.thoughts.filter((t) => t.title === "Первая строка").length;
    });
    assert.equal(count, 1);
    assert.deepEqual(errors, []);
    console.log(
      "Widget journal: task/thought/food, completion, idempotency and restart passed.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

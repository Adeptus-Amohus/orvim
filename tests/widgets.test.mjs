import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { widgetSnapshot } from "../src/features/workspace/widget-model.js";
const now = new Date("2026-11-05T02:00:00").valueOf();
const data = {
  languageMode: "ru",
  foodTarget: 2200,
  lifePreferences: { personalDay: { enabled: true, start: "06:00" } },
  tasks: [
    { id: 1, title: "No project", createdDate: "2026-11-05", done: false },
    {
      id: 2,
      title: "Project undated",
      createdDate: "2026-11-05",
      context: "Site",
    },
    { id: 3, title: "Future", date: "2026-11-06", time: "18:00" },
  ],
  events: [
    {
      id: 5,
      title: "Workout",
      date: "2026-11-05",
      start: "18:00",
      end: "18:45",
    },
  ],
  foodLogs: [{ date: "2026-11-05", occurredAt: now, calories: 150 }],
  connectionSettings: { apiKey: "must not leave" },
  thoughts: [{ id: 42, body: "private thought text" }],
};
test("widget keeps home task/date rules and schedule boundaries", () => {
  const result = widgetSnapshot({ data }, now);
  const today = result.days.find((d) => d.date === "2026-11-05");
  assert.deepEqual(
    today.items.map((r) => r.id),
    [5, 1],
  );
  assert.equal(today.items[0].end, "18:45");
  assert.equal(result.days.find((d) => d.date === "2026-11-06").items[0].id, 3);
});
test("nutrition respects personal day before midnight boundary", () => {
  const result = widgetSnapshot({ data }, now);
  assert.equal(result.dayStartMinutes, 360);
  assert.equal(result.days.find((d) => d.date === "2026-11-04").calories, 150);
  assert.equal(result.days.find((d) => d.date === "2026-11-05").calories, 0);
});
test("cache projection never includes API keys or unrelated private records", () => {
  const serialized = JSON.stringify(widgetSnapshot({ data }, now));
  assert.ok(!serialized.includes("must not leave"));
  assert.ok(!serialized.includes("private thought text"));
});
test("widget exposes distant schedule dates, colors and reusable meal portions", () => {
  const result = widgetSnapshot(
    {
      data: {
        ...data,
        events: [
          ...data.events,
          {
            id: 90,
            title: "Old",
            date: "2025-01-02",
            start: "09:00",
            end: "10:00",
            tone: "scarlet",
          },
        ],
        savedMeals: [
          {
            name: "Гречка",
            grams: 200,
            calories: 220,
            protein: 8,
            fat: 2,
            carbs: 42,
          },
        ],
        foodLogs: [
          { id: 1, name: "Курица", grams: 100, calories: 165 },
          { id: 2, name: "Курица", grams: 200, calories: 330 },
          { id: 3, name: "Soup", calories: 150 },
        ],
      },
    },
    now,
  );
  assert.equal(
    result.days.find((row) => row.date === "2025-01-02").items[0].tone,
    "scarlet",
  );
  assert.equal(result.savedMeals[0].grams, 200);
  assert.deepEqual(
    result.recentMeals.map((row) => row.name),
    ["Soup", "Курица"],
  );
  assert.equal(result.recentMeals[1].grams, 200);
  assert.equal(result.recentMeals[1].calories, 330);
});
test("day rollover drops old task date and locales resolve", () => {
  const later = widgetSnapshot(
    { data: { ...data, languageMode: "system" } },
    new Date("2026-11-07T07:00:00").valueOf(),
    "en-US",
  );
  assert.equal(later.language, "en");
  assert.equal(later.days.find((d) => d.date === "2026-11-07").items.length, 0);
});
test("widgets carry all appearance settings and reject invalid colors", () => {
  for (const palette of ["sun", "pine", "scarlet", "winter", "custom"]) {
    for (const appearance of ["light", "dark", "system"]) {
      const result = widgetSnapshot(
        { data: { ...data, palette, appearance, customColor: "#ab1234" } },
        now,
      );
      assert.equal(result.palette, palette);
      assert.equal(result.appearance, appearance);
      assert.equal(result.customColor, "#ab1234");
    }
  }
  assert.equal(
    widgetSnapshot(
      { data: { ...data, palette: "invalid", customColor: "url(x)" } },
      now,
    ).palette,
    "sun",
  );
  assert.equal(
    widgetSnapshot({ data: { ...data, customColor: "url(x)" } }, now)
      .customColor,
    "#8c6ad8",
  );
});
test("every colour offered for an event is known to the Android widget", () => {
  const offered = [
    ...readFileSync("src/features/workspace/markup.html", "utf8").matchAll(
      /data-event-tone="(\w+)"/g,
    ),
  ].map((match) => match[1]);
  assert.ok(offered.length >= 5);
  const theme = readFileSync(
    "src-tauri/gen/android/app/src/main/java/local/lifeos/client/OrvimWidgetTheme.kt",
    "utf8",
  );
  const known = theme.slice(
    theme.indexOf("fun tone("),
    theme.indexOf("fun resourceColor("),
  );
  // The widget draws whatever it does not know as "sun".
  for (const tone of new Set(offered))
    if (tone !== "sun") assert.ok(known.includes(`"${tone}" ->`), tone);
});
test("a long history fits the launcher and keeps the days around today", () => {
  const day = (shift) => {
      const date = new Date("2026-11-05T12:00:00");
      date.setDate(date.getDate() + shift);
      return date.toLocaleDateString("en-CA");
    },
    events = [];
  for (let shift = -1500; shift <= 400; shift++)
    for (let index = 0; index < 10; index++)
      events.push({
        id: events.length + 100,
        title: "Повторяющаяся встреча с длинным названием",
        date: day(shift),
        start: "09:00",
        end: "10:00",
      });
  const result = widgetSnapshot({ data: { ...data, events } }, now),
    dates = result.days.map((row) => row.date);
  assert.ok(new TextEncoder().encode(JSON.stringify(result)).length < 2e6);
  assert.deepEqual(dates, [...dates].sort());
  for (let shift = -7; shift <= 400; shift++)
    assert.ok(dates.includes(day(shift)), "day " + shift);
  assert.ok(dates.includes(day(-60)), "recent past fits");
  assert.ok(!dates.includes(day(-1500)), "the oldest days are left out");
  // An ordinary history is passed on whole.
  const small = widgetSnapshot(
    { data: { ...data, events: events.slice(0, 50) } },
    now,
  );
  assert.ok(small.days.some((row) => row.date === day(-1500)));
});

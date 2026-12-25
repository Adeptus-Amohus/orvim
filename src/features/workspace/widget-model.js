import { homeItems, taskDay } from "./changes.js";
import { lifeRecordDay, lifeDayStart } from "./life-tracking-model.js";
import { statsDay, statsShift } from "./life-period.js";
import { regionFor } from "./regional-format.js";

/**
 * The launcher refuses more than 2 MB. The days around today always stay, then
 * come the days ahead, and the oldest ones are left out first.
 */
function fitDays(result, today) {
  const size = (value) =>
      new TextEncoder().encode(JSON.stringify(value)).length + 1,
    from = statsShift(today, -7),
    until = statsShift(today, 14),
    kept = new Set();
  let room = 1_900_000 - size({ ...result, days: [] });
  for (const row of [
    ...result.days.filter((row) => row.date >= from),
    ...result.days.filter((row) => row.date < from).reverse(),
  ]) {
    room -= size(row);
    if (room < 0 && (row.date < from || row.date > until)) break;
    kept.add(row);
  }
  return { ...result, days: result.days.filter((row) => kept.has(row)) };
}

// The launcher receives only this small projection, never the database or keys.
export function widgetSnapshot(snapshot, now = Date.now(), locale = "ru") {
  const data = snapshot.data,
    today = statsDay(new Date(now));
  const days = [
    ...new Set(
      [
        ...Array.from({ length: 16 }, (_, i) => statsShift(today, i - 1)),
        ...(data.events || []).map((row) => row.date),
        ...(data.tasks || []).map((row) => row.date),
      ].filter((day) => /^\d{4}-\d{2}-\d{2}$/.test(day || "")),
    ),
  ].sort();
  const meal = (row) => {
    const grams = Number(row.grams) > 0 ? Number(row.grams) : null;
    return {
      name: String(row.name || "").slice(0, 180),
      ...(grams ? { grams } : {}),
      ...Object.fromEntries(
        ["calories", "protein", "fat", "carbs"].map((key) => [
          key,
          Number(row[key]) || 0,
        ]),
      ),
      estimated: row.nutritionSource === "estimate",
    };
  };
  const recentMeals = new Map();
  for (const row of [...(data.foodLogs || [])].sort(
    (a, b) =>
      (b.occurredAt || b.loggedAt || b.id) -
      (a.occurredAt || a.loggedAt || a.id),
  )) {
    const key = String(row.name || "")
      .trim()
      .toLocaleLowerCase();
    if (key && !recentMeals.has(key)) recentMeals.set(key, meal(row));
    if (recentMeals.size >= 50) break;
  }
  // One pass over the records instead of one for every day: this runs on a
  // phone after each change, and a year holds hundreds of days.
  const planned = new Map(days.map((day) => [day, { tasks: [], events: [] }]));
  for (const row of data.tasks || [])
    planned.get(taskDay(row))?.tasks.push(row);
  for (const row of data.events || []) planned.get(row.date)?.events.push(row);
  const tones = new Map();
  for (const project of data.projects || [])
    if (!tones.has(project.name)) tones.set(project.name, project.tone);
  const food = new Map();
  for (const row of data.foodLogs || []) {
    const day = lifeRecordDay(row, data, "foodLogs");
    if (planned.has(day))
      food.set(day, (food.get(day) || 0) + (Number(row.calories) || 0));
  }
  const requested =
    data.languageMode === "system" ? locale : data.languageMode || locale;
  const language = String(requested).startsWith("en") ? "en" : "ru",
    region = regionFor(language, data.uiPreferences);
  const result = {
    version: 1,
    updatedAt: now,
    language,
    twelveHour: region.twelveHour,
    sundayFirst: region.sundayFirst,
    appearance: ["light", "dark"].includes(data.appearance)
      ? data.appearance
      : "system",
    palette: ["sun", "pine", "scarlet", "winter", "custom"].includes(
      data.palette,
    )
      ? data.palette
      : "sun",
    customColor: /^#[0-9a-f]{6}$/i.test(data.customColor || "")
      ? data.customColor
      : "#8c6ad8",
    dayStartMinutes: lifeDayStart(data),
    ai: {
      provider: String(data.connectionSettings?.aiProvider || "openai"),
      model: String(data.connectionSettings?.aiModel || ""),
    },
    appliedOperations: (data.uiPreferences?.widgetReceipts || []).map(
      (row) => row.key,
    ),
    savedMeals: (data.savedMeals || []).map(meal),
    recentMeals: [...recentMeals.values()],
    days: days.map((day) => {
      const rows = homeItems(planned.get(day), day);
      return {
        date: day,
        items: rows.slice(0, 200).map(({ kind, item }) => ({
          kind,
          id: item.id,
          title: String(item.title || "").slice(0, 180),
          start: item.start || item.time || "",
          end: item.end || "",
          duration: Number(item.duration) || 30,
          done: Boolean(item.done),
          tone: item.tone || tones.get(item.context) || data.palette || "sun",
        })),
        total: rows.length,
        calories: Math.round(food.get(day) || 0),
        foodTarget: Math.max(0, Number(data.foodTarget) || 0),
      };
    }),
  };
  return fitDays(result, today);
}

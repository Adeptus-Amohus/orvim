import { homeItems } from "./changes.js";
import { lifeRecordDay, lifeDayStart } from "./life-tracking-model.js";
import { statsDay, statsShift } from "./life-period.js";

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
  const food = new Map();
  for (const row of data.foodLogs || []) {
    const day = lifeRecordDay(row, data, "foodLogs");
    if (days.includes(day))
      food.set(day, (food.get(day) || 0) + (Number(row.calories) || 0));
  }
  const requested =
    data.languageMode === "system" ? locale : data.languageMode || locale;
  return {
    version: 1,
    updatedAt: now,
    language: String(requested).startsWith("en") ? "en" : "ru",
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
      const rows = homeItems(data, day);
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
          tone:
            item.tone ||
            (data.projects || []).find(
              (project) => project.name === item.context,
            )?.tone ||
            data.palette ||
            "sun",
        })),
        total: rows.length,
        calories: Math.round(food.get(day) || 0),
        foodTarget: Math.max(0, Number(data.foodTarget) || 0),
      };
    }),
  };
}

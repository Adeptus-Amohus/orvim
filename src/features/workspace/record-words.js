// A record in plain words, for a person who compares two devices. Every section
// is told the way its editor shows it. Keys, links and the marks the app keeps
// for itself stay out: nobody can choose a version by them.
import {
  localDay,
  localTime,
  personalProject,
  withoutProject,
} from "./changes.js";
import {
  collectionSettings,
  collectionStatus,
  defaultCollection,
  stageName,
} from "./collection-settings.js";
import { moneyText, numberFormat } from "./formatters.js";
import { foodRecordDateTime } from "./life-tracking-model.js";
import {
  workflowFor,
  workflowPriority,
  workflowStatus,
} from "./project-workflow.js";
import { clockText } from "./regional-format.js";
import { measureText, unitText } from "./workout-session.js";

const UNIT_SPACE = "\u00a0";
/** Names the app gave by itself; all others belong to the person. */
const appGivenNames = {
  category: [
    "Еда",
    "Транспорт",
    "Дом",
    "Здоровье",
    "Покупки",
    "Подарки",
    "Другое",
    "Зарплата",
    "Начальный остаток",
  ],
  tag: ["Работа", "Общение", "Боль", "Отдых"],
  stage: [
    "План",
    "В работе",
    "Готово",
    "Не задан",
    "Высокий",
    "Средний",
    "Низкий",
  ],
};
const storedCodes = {
  tone: {
    sun: ["Солнце", "Sun"],
    pine: ["Хвоя", "Pine"],
    scarlet: ["Алый", "Scarlet"],
    winter: ["Зимний синий", "Winter blue"],
    neutral: ["Нейтральный", "Neutral"],
  },
  meal: {
    breakfast: ["Завтрак", "Breakfast"],
    lunch: ["Обед", "Lunch"],
    dinner: ["Ужин", "Dinner"],
    snack: ["Перекус", "Snack"],
  },
  origin: {
    label: ["С этикетки", "From a label"],
    estimate: ["Примерная оценка", "Estimate"],
  },
  money: {
    expense: ["Расход", "Expense"],
    income: ["Доход", "Income"],
    transfer: ["Перевод", "Transfer"],
    both: ["Расход и доход", "Expense and income"],
  },
  entry: {
    book: ["Книга", "Book"],
    film: ["Фильм", "Film"],
    anime: ["Аниме", "Anime"],
    game: ["Игра", "Game"],
    material: ["Материал", "Material"],
  },
  goal: {
    result: ["Результат упражнения", "Exercise result"],
    count: ["Количество тренировок", "Workout count"],
  },
};

const doseUnits = { мг: "mg", мкг: "mcg", МЕ: "IU", г: "g" };

/** How every section is told: [stored fields, Russian, English, value]. */
const recordFields = (() => {
  const written = (value) => String(value).trim(),
    code = (kind) => (value, row, w) =>
      storedCodes[kind][value] ? w.t(...storedCodes[kind][value]) : "",
    day = (value, row, w) => w.day(value),
    clock = (value) => clockText(value),
    mealTime = (value, row) => clockText(foodRecordDateTime(row).time),
    flag = (value, row, w) => (value ? w.t("Да", "Yes") : w.t("Нет", "No")),
    counted = (value, row, w) => (value.length ? w.number(value.length) : ""),
    listed = (value) => value.join(", "),
    measured = (ru, en) => (value, row, w) => w.amount(value, ru, en),
    rated = (value, row, w) => w.share(value, 5),
    named = (kind) => (value, row, w) => w.named(kind, value),
    money = (value, row, w) => w.money(value, row.currency),
    goalAmount = (value, row, w) => w.measure(value, row.unit),
    account = (key, row, w) =>
      key &&
      ((w.data.uiPreferences?.financeAccounts || []).find((a) => a.key === key)
        ?.name ||
        w.t("Удалённый счёт", "Deleted account")),
    // The section of tasks without a project is named by the app.
    projectText = (value, row, w) =>
      row.system === "unassigned" ? w.ctx.appWords(value) : written(value),
    workflowText = (find) => (value, row, w) => {
      const project = (w.data.projects || []).find(
        (item) => item.name === row.context,
      );
      return w.named("stage", find(row, workflowFor(project)).label);
    },
    collectionText = (show) => (value, row, w) =>
      show(row.config || defaultCollection(row.name), w);

  const title = ["title", "Название", "Name", written],
    name = ["name", "Название", "Name", written],
    description = ["description", "Описание", "Description", written],
    note = ["note", "Заметка", "Note", written],
    date = ["date", "Дата", "Date", day],
    time = ["time", "Время", "Time", clock],
    done = ["done", "Выполнено", "Completed", flag],
    duration = ["duration", "Длительность", "Duration", measured("мин", "min")],
    tone = ["tone", "Цвет", "Color", code("tone")],
    materials = ["materialIds", "Материалы", "Materials", counted],
    planned = [
      ["workflowStatus status", "Этап", "Stage", workflowText(workflowStatus)],
      [
        "workflowPriority priority",
        "Приоритет",
        "Priority",
        (value, row, w) =>
          value === "none" ? "" : workflowText(workflowPriority)(value, row, w),
      ],
      ["repeat", "Повтор", "Repeat", repeatWords],
      materials,
    ],
    nutrition = [
      ["mealType", "Приём пищи", "Meal", code("meal")],
      [
        "calories",
        "Калории",
        "Calories",
        (value, row, w) => w.t(w.ctx.shownCalories(value), w.number(value)),
      ],
      ["protein", "Белки", "Protein", measured("г", "g")],
      ["fat", "Жиры", "Fat", measured("г", "g")],
      ["carbs", "Углеводы", "Carbs", measured("г", "g")],
      ["grams", "Порция", "Portion", measured("г", "g")],
      ["nutritionSource", "Источник данных", "Data source", code("origin")],
    ],
    plans = [
      [
        "context",
        "Проект",
        "Project",
        (value, row, w) =>
          withoutProject(value)
            ? w.ctx.appWords(personalProject)
            : written(value),
      ],
      date,
    ];

  return {
    projects: [
      ["name", "Название", "Name", projectText],
      ["description", "Описание", "Description", projectText],
      tone,
      [
        "workflow",
        "Этапы и приоритеты",
        "Stages and priorities",
        (value, row, w) =>
          [...(value.statuses || []), ...(value.priorities || [])]
            .map((item) => w.named("stage", item.label))
            .join(", "),
      ],
      materials,
    ],
    tasks: [
      title,
      description,
      ...plans,
      time,
      duration,
      done,
      ...planned,
      ["createdDate", "Создано", "Created", day],
    ],
    events: [
      title,
      description,
      ...plans,
      ["start", "Начало", "Start", clock],
      ["end", "Окончание", "End", clock],
      done,
      tone,
      ...planned,
    ],
    thoughts: [
      // A thought without a name of its own is called by its first line.
      [
        "title",
        "Название",
        "Name",
        (value, row) => (row.titleAuto ? "" : written(value)),
      ],
      ["body", "Текст", "Text", written],
      ["topic", "Тема", "Topic", written],
      date,
      [
        "pinned",
        "Закреплено",
        "Pinned",
        (value, row, w) => (value ? w.t("Да", "Yes") : ""),
      ],
      ["links", "Связанные записи", "Linked entries", counted],
      materials,
    ],
    checkins: [
      ["at", "Когда", "When", (value, row, w) => w.moment(value)],
      ["mood", "Настроение", "Mood", rated],
      ["energy", "Энергия", "Energy", rated],
      ["stress", "Стресс", "Stress", rated],
      [
        "tags",
        "Что происходило",
        "What was going on",
        (value, row, w) => value.map((tag) => w.named("tag", tag)).join(", "),
      ],
      note,
    ],
    sleepLogs: [
      date,
      ["hours", "Часы сна", "Hours of sleep", measured("ч", "h")],
      ["quality", "Качество сна", "Sleep quality", rated],
      note,
    ],
    foodLogs: [
      name,
      date,
      ["occurredAt time loggedAt", "Время", "Time", mealTime],
      ...nutrition,
      note,
    ],
    waterLogs: [
      date,
      ["occurredAt", "Время", "Time", mealTime],
      ["ml", "Вода", "Water", measured("мл", "ml")],
    ],
    workouts: [
      name,
      [
        "focus",
        "Направление",
        "Focus",
        (value, row) => (value === row.name ? "" : written(value)),
      ],
      date,
      time,
      duration,
      done,
      ["entries", "Упражнения", "Exercises", exerciseWords],
      ["effort", "Сложность", "Effort", rated],
      [
        "steps",
        "Шаги",
        "Steps",
        (value, row, w) => (value ? w.number(value) : ""),
      ],
      [
        "goalKeys",
        "Цели",
        "Goals",
        (keys, row, w) =>
          (w.data.trainingGoals || [])
            .filter((goal) => keys.includes(goal.goalKey))
            .map((goal) => goal.name)
            .join(", "),
      ],
      ["result", "Заметка", "Note", written],
    ],
    trainingGoals: [
      name,
      ["kind", "Тип цели", "Goal type", code("goal")],
      [
        "focus",
        "Упражнение",
        "Exercise",
        (value, row) => (row.kind === "count" ? "" : written(value)),
      ],
      [
        "calculation",
        "Как считать прогресс",
        "How progress is counted",
        (value, row, w) =>
          row.kind === "count"
            ? ""
            : value === "total"
              ? w.t("Всего за период", "Total for the period")
              : ["раз", "кг"].includes(row.unit)
                ? w.t("За один подход", "Per set")
                : w.t("За одно занятие", "Per session"),
      ],
      ["baseline", "Начальное значение", "Starting value", goalAmount],
      ["current", "Сейчас", "Now", goalAmount],
      ["target", "Цель", "Goal", goalAmount],
      ["from", "Начало", "Start", day],
      [
        "until",
        "Окончание",
        "End",
        (value, row, w) => (value ? w.day(value) : ""),
      ],
    ],
    archiveItems: [
      name,
      [
        "category",
        "Коллекция",
        "Collection",
        (value, row, w) =>
          value === "@project-materials"
            ? w.t("Материалы проекта", "Project materials")
            : w.ctx.collectionLabel(value),
      ],
      ["creator", "Автор", "Creator", written],
      ["kind", "Тип записи", "Entry type", code("entry")],
      [
        "status statusPhase",
        "Статус",
        "Status",
        (value, row, w) => {
          const config = collectionSettings(w.data, row.category),
            id = collectionStatus(row, config);
          return stageName(
            w.ctx,
            config.statuses.find((status) => status.id === id).label,
          );
        },
      ],
      [
        "progress",
        "Прогресс",
        "Progress",
        ({ current, total }, row, w) =>
          total
            ? w.share(current || 0, total)
            : current
              ? w.number(current)
              : "",
      ],
      [
        "rating",
        "Оценка",
        "Rating",
        (value, row, w) => (value ? w.share(value, row.ratingMax || 5) : ""),
      ],
      ["genres", "Жанры", "Genres", listed],
      date,
      ["review", "Отзыв", "Review", written],
      ["url", "Ссылка", "Link", written],
      [
        "attachments",
        "Файлы",
        "Files",
        (value) => value.map((file) => file.name).join(", "),
      ],
    ],
    savedMeals: [name, ...nutrition],
    taskTemplates: [
      name,
      [
        "items",
        "Задачи",
        "Tasks",
        (value) => value.map((item) => item.title).join(", "),
      ],
    ],
    financeLogs: [
      ["type", "Операция", "Transaction", code("money")],
      ["amount", "Сумма", "Amount", money],
      [
        "category",
        "Категория",
        "Category",
        (value, row, w) =>
          row.type === "transfer" ? "" : w.named("category", value),
      ],
      ["accountKey", "Счёт", "Account", account],
      ["toAccountKey", "На счёт", "To account", account],
      date,
      note,
    ],
    exercises: [
      name,
      ["unit", "Единица", "Unit", (value, row, w) => unitText(w.ctx, value)],
      duration,
      description,
    ],
    stepLogs: [
      date,
      ["count", "Шаги", "Steps", (value, row, w) => w.number(value)],
    ],
    recoveryLogs: [["kind", "Название", "Name", written], date, duration, note],
    weightLogs: [
      date,
      ["kg", "Вес", "Weight", (value, row, w) => w.measure(value, "кг")],
      note,
    ],
    illnessLogs: [
      ["date", "Начало", "Start", day],
      ["until", "Последний день", "Last day", day],
      note,
    ],
    nutrientLogs: [
      name,
      [
        "amount",
        "Количество",
        "Amount",
        (value, row, w) =>
          w.amount(value, row.unit, doseUnits[row.unit] || row.unit),
      ],
      date,
      note,
    ],
    "@categories": [
      [
        "name",
        "Название",
        "Name",
        (value, row, w) => w.ctx.collectionLabel(value),
      ],
      [
        "config name",
        "Статусы",
        "Statuses",
        collectionText((config, w) =>
          config.statuses
            .map((status) => stageName(w.ctx, status.label))
            .join(", "),
        ),
      ],
      [
        "config name",
        "Оценка",
        "Rating",
        collectionText((config, w) =>
          config.ratingEnabled
            ? w.t("До ", "Up to ") + config.ratingMax
            : w.t("Выключена", "Off"),
        ),
      ],
      [
        "config name",
        "Жанры",
        "Genres",
        collectionText((config) => listed(config.genres || [])),
      ],
    ],
    "@financeCategories": [
      ["name", "Название", "Name", named("category")],
      ["type", "Операция", "Transaction", code("money")],
      ["color", "Цвет", "Color", written],
    ],
    "@financeAccounts": [
      name,
      ["currency", "Валюта", "Currency", written],
      ["from", "Учёт с даты", "Track from date", day],
    ],
    "@financeBudgets": [
      ["category", "Категория", "Category", named("category")],
      ["limit", "Лимит на месяц", "Monthly limit", money],
    ],
  };
})();

/** "каждую неделю после выполнения до 24 дек." */
function repeatWords(rule, row, { ctx, t }) {
  if (!rule.frequency) return "";
  return (
    (rule.frequency === "daily"
      ? t("Каждый день", "Daily")
      : t("Каждую неделю", "Weekly")) +
    (rule.mode === "completion"
      ? t(" после выполнения", " after completion")
      : "") +
    (rule.until ? t(" до ", " until ") + ctx.datedLabel(rule.until) : "")
  );
}
/** "Присед · план 60 кг × 3 · сделано 62,5 кг × 8, 60 кг × 6", one a line. */
function exerciseWords(entries, row, { t, measure, share }) {
  const lines = entries.map((entry) => {
    const { unit } = entry,
      sets = entry.sets > 1 ? " × " + entry.sets : "",
      results = (entry.setResults || [])
        .filter((set) => set.done && Number.isFinite(set.value))
        .map(
          (set) =>
            measure(set.value, unit) +
            (Number.isFinite(set.reps) && unit !== "раз"
              ? " × " + set.reps
              : ""),
        );
    if (!results.length && entry.done && Number.isFinite(entry.value))
      results.push(measure(entry.value, unit) + sets);
    return [
      entry.name,
      Number.isFinite(entry.plannedValue) &&
        t("план ", "plan ") + measure(entry.plannedValue, unit) + sets,
      results.length
        ? t("сделано ", "done ") + results.join(", ")
        : entry.done && t("сделано", "done"),
      entry.effort && t("сложность ", "effort ") + share(entry.effort, 5),
    ]
      .filter(Boolean)
      .join(" · ");
  });
  return lines.length > 1
    ? lines.map((line) => "\n– " + line).join("")
    : lines.join("");
}
/** Numbers, dates and names in the language of the interface. */
function recordWording(ctx, data) {
  const t = ctx.translate,
    number = (value) =>
      numberFormat(ctx.displayLocale(), { maximumFractionDigits: 2 }).format(
        value,
      );
  return {
    ctx,
    data: data || {},
    t,
    number,
    named: (kind, value) =>
      appGivenNames[kind].includes(value)
        ? ctx.appWords(value)
        : String(value).trim(),
    amount: (value, ru, en) => number(value) + UNIT_SPACE + t(ru, en),
    share: (value, whole) =>
      [number(value), t("из", "of"), number(whole)].join(UNIT_SPACE),
    measure: (value, unit) =>
      measureText(ctx, value, unit) + UNIT_SPACE + unitText(ctx, unit, value),
    money: (value, currency) =>
      currency
        ? moneyText(value, currency, ctx.displayLocale())
        : number(value),
    day: (value) => (value ? ctx.datedLabel(value) : t("Без даты", "No date")),
    moment(at) {
      const date = new Date(at);
      return ctx.datedLabel(localDay(date)) + ", " + clockText(localTime(date));
    },
  };
}
function fieldWords([keys, ru, en, show], row, w) {
  const key = keys.split(" ").find((item) => row[item] != null);
  const value = key && show(row[key], row, w);
  return value ? { id: ru, label: w.t(ru, en), value } : null;
}
/** What the record says, in the order of its editor. */
export function recordWords(ctx, collection, row, data) {
  const w = recordWording(ctx, data);
  return (recordFields[collection] || []).flatMap((field, order) => {
    const line = fieldWords(field, row, w);
    return line ? [{ ...line, order }] : [];
  });
}
/** The record as people call it: by its name, otherwise by its sum or day. */
export function recordHeading(ctx, collection, row) {
  const w = recordWording(ctx),
    day = row.date ? w.day(row.date) : "";
  if (row.system === "unassigned") return ctx.appWords(row.name);
  if (collection === "@categories") return ctx.collectionLabel(row.name);
  if (collection === "@financeCategories") return w.named("category", row.name);
  if (collection === "@financeBudgets")
    return w.named("category", row.category);
  if (row.title || row.name) return row.title || row.name;
  if (collection === "checkins") return w.moment(row.at);
  if (collection === "financeLogs")
    return w.money(row.amount, row.currency) + " · " + day;
  if (collection === "waterLogs")
    return w.amount(row.ml, "мл", "ml") + " · " + day;
  return day;
}
/** One differing field: its name and the value as people read it. */
export function recordField(ctx, collection, key, value, row, data) {
  const w = recordWording(ctx, data),
    field = (recordFields[collection] || []).find(([keys]) =>
      keys.split(" ").includes(key),
    );
  if (field)
    return {
      label: w.t(field[1], field[2]),
      value: fieldWords(field, { ...row, [key]: value }, w)?.value || "",
    };
  // A mark of the app: when it was made is all a person can judge it by.
  return {
    label: w.t("Служебная отметка", "Internal mark"),
    value:
      value == null
        ? ""
        : typeof value === "number" && value > 1e12
          ? w.moment(value)
          : typeof value === "object"
            ? w.t("Данные программы", "App data")
            : typeof value === "boolean"
              ? w.t(...(value ? ["Да", "Yes"] : ["Нет", "No"]))
              : String(value).slice(0, 80),
  };
}

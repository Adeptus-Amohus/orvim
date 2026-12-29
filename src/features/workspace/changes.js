import assistantFields from "./actions-schema.json" with { type: "json" };
import { goalState } from "./training-model.js";
import { backdateAccounts, setOpening } from "./finance-ledger.js";
import {
  stampLifeRecord,
  foodRecordDateTime,
  setFoodRecordDateTime,
} from "./life-tracking-model.js";
export const editableCollections = [
  "tasks",
  "events",
  "projects",
  "thoughts",
  "archiveItems",
  "sleepLogs",
  "foodLogs",
  "waterLogs",
  "workouts",
  "trainingGoals",
  "financeLogs",
  "exercises",
  "stepLogs",
];
// The built-in lists are stored in Russian and shown translated, so an answer
// or a file in English names the same collection, not a second one beside it.
const englishNames = {
  archiveItems: {
    anime: "Аниме",
    books: "Книги",
    films: "Фильмы",
    imported: "Импорт",
    movies: "Фильмы",
  },
  financeLogs: {
    food: "Еда",
    gifts: "Подарки",
    health: "Здоровье",
    home: "Дом",
    other: "Другое",
    salary: "Зарплата",
    shopping: "Покупки",
    transport: "Транспорт",
  },
};
/**
 * The stored name for a written one; the person's own list comes first.
 * @param {"archiveItems" | "financeLogs"} kind
 * @param {any} name
 * @param {string[]} taken
 */
export function storedCategory(kind, name, taken) {
  const written = String(name ?? "").trim(),
    key = written.toLocaleLowerCase("ru"),
    names = englishNames[kind];
  return (
    taken.find((item) => item.toLocaleLowerCase("ru") === key) ||
    (Object.hasOwn(names, key) ? names[key] : written)
  );
}
/** Answers may also hold these two: they are not lists of their own. */
export const assistantOnly = ["financeAccounts", "projectFiles"];
export const changeLimit = 500;
const sameName = (left, right) =>
  String(left ?? "")
    .trim()
    .toLocaleLowerCase("ru") ===
  String(right ?? "")
    .trim()
    .toLocaleLowerCase("ru");
/** The account an answer means: by its key, otherwise by name and currency. */
export const namedAccount = (accounts, record) =>
  accounts.find((account) => account.key === record.key) ||
  accounts.find(
    (account) =>
      account.currency === record.currency &&
      sameName(account.name, record.name),
  );
/**
 * Transactions of an answer that are already written down: the same account,
 * day, kind and sum. Two equal purchases in a statement against one saved
 * entry leave the second one new. Returns the places in `changes`.
 */
export function repeatedOperations(data, changes) {
  const accounts = data.uiPreferences?.financeAccounts || [],
    keys = new Map(),
    known = new Map(),
    repeated = new Set();
  const sign = (row) =>
    [
      row.accountKey,
      row.toAccountKey || "",
      row.date,
      row.type,
      Math.round(row.amount * 100),
      row.currency,
    ].join("|");
  for (const row of data.financeLogs || [])
    if (!row.openingCredit && !row.legacyFinance) {
      known.set(sign(row), (known.get(sign(row)) || 0) + 1);
      // The other side of a transfer between two accounts of the person.
      if (row.type === "transfer")
        for (const [accountKey, type] of [
          [row.accountKey, "expense"],
          [row.toAccountKey, "income"],
        ]) {
          const side = sign({ ...row, accountKey, toAccountKey: "", type });
          known.set(side, (known.get(side) || 0) + 1);
        }
    }
  for (const change of changes)
    if (
      change?.collection === "financeAccounts" &&
      change.operation === "upsert"
    ) {
      const record = JSON.parse(change.data),
        account = namedAccount(accounts, record);
      if (account) keys.set(record.key, account.key);
    }
  for (const [index, change] of changes.entries()) {
    if (
      change?.collection !== "financeLogs" ||
      change.operation !== "upsert" ||
      (change.id !== null && change.id !== undefined)
    )
      continue;
    const record = JSON.parse(change.data),
      mark = sign({
        ...record,
        accountKey: keys.get(record.accountKey) || record.accountKey,
      }),
      left = known.get(mark) || 0;
    if (!left) continue;
    known.set(mark, left - 1);
    repeated.add(index);
  }
  return repeated;
}
/**
 * What an answer takes away from the records that exist: how many it deletes,
 * how many lose a written text and how many are rewritten. `ask` says that one
 * press of a button is not enough for that.
 */
export function lossOf(data, changes, skipped = new Set()) {
  const loss = { deleted: 0, emptied: 0, edited: 0, ask: false };
  let project = false;
  for (const [index, change] of changes.entries()) {
    if (skipped.has(index) || !Array.isArray(data[change?.collection]))
      continue;
    const byDay = ["sleepLogs", "stepLogs"].includes(change.collection),
      values = change.data ? JSON.parse(change.data) : {},
      target = byDay ? change.id || values?.date : change.id,
      old =
        target == null
          ? null
          : data[change.collection].find(
              (row) => row[byDay ? "date" : "id"] === target,
            );
    if (!old) continue;
    if (change.operation === "delete") {
      loss.deleted++;
      project ||= change.collection === "projects";
    } else if (
      ["title", "name", "body", "description", "review", "note"].some(
        (key) =>
          Object.hasOwn(values, key) &&
          String(old[key] ?? "").trim() &&
          !String(values[key] ?? "").trim(),
      )
    )
      loss.emptied++;
    else loss.edited++;
  }
  loss.ask = project || loss.deleted + loss.emptied >= 2 || loss.edited >= 10;
  return loss;
}
const forbidden = new Set(["__proto__", "prototype", "constructor"]);
export function safeObject(value) {
  if (!value || typeof value !== "object") return true;
  return Object.entries(value).every(
    ([key, child]) => !forbidden.has(key) && safeObject(child),
  );
}
export function proposedSnapshot(
  snapshot,
  changes,
  resolvedCovers = new Map(),
  { skipped = new Set(), files = new Map() } = {},
) {
  if (!Array.isArray(changes) || changes.length > changeLimit)
    throw Error("Слишком много изменений за один запрос.");
  const result = structuredClone(snapshot),
    data = result.data,
    accountKeys = new Map(),
    chosen = changes.filter((_, index) => !skipped.has(index));
  let posted = Date.now();
  // Whatever order an answer has: an account comes before its transactions,
  // a file goes to a project that is already there.
  const place = (change) =>
    change?.collection === "financeAccounts"
      ? 0
      : change?.collection === "projectFiles"
        ? 2
        : 1;
  for (const [changeIndex, change] of [...changes.entries()].sort(
    (a, b) => place(a[1]) - place(b[1]),
  )) {
    if (skipped.has(changeIndex)) continue;
    if (
      !change ||
      typeof change !== "object" ||
      Array.isArray(change) ||
      Object.keys(change).some(
        (key) => !["operation", "collection", "id", "data"].includes(key),
      )
    )
      throw Error("Некорректная структура команды ИИ.");
    if (
      ![...editableCollections, ...assistantOnly].includes(change.collection) ||
      !["upsert", "delete"].includes(change.operation) ||
      (assistantOnly.includes(change.collection) &&
        (change.operation !== "upsert" || change.id))
    )
      throw Error("ИИ предложил неподдерживаемое действие.");
    const special = assistantOnly.includes(change.collection);
    const rows = special ? [] : data[change.collection];
    if (!Array.isArray(rows)) throw Error("Не найдена коллекция.");
    const idField = ["sleepLogs", "stepLogs"].includes(change.collection)
      ? "date"
      : "id";
    let record = change.operation === "upsert" ? JSON.parse(change.data) : null;
    if (
      record &&
      Object.keys(record).some(
        (key) => !assistantFields[change.collection]?.includes(key),
      )
    )
      throw Error(
        "ИИ предложил несуществующее или недоступное поле: " +
          Object.keys(record)
            .filter((key) => !assistantFields[change.collection]?.includes(key))
            .join(", "),
      );
    for (const [field, value] of Object.entries(record || {})) {
      const rule = assistantFields._collectionConstraints?.[
        change.collection
      ]?.[field] ||
        assistantFields._constraints[field] || { type: "string" };
      const valid =
        value === null
          ? rule.nullable
          : rule.type === "boolean"
            ? typeof value === "boolean"
            : rule.type === "number"
              ? typeof value === "number" &&
                Number.isFinite(value) &&
                value >= rule.min &&
                value <= rule.max &&
                (!rule.enum || rule.enum.includes(value))
              : rule.type === "time"
                ? typeof value === "string" &&
                  ((rule.empty && value === "") ||
                    /^([01]\d|2[0-3]):[0-5]\d$/.test(value))
                : rule.type === "date"
                  ? typeof value === "string" &&
                    ((rule.empty && value === "") ||
                      (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
                        !isNaN(Date.parse(value)) &&
                        new Date(value).toISOString().slice(0, 10) === value))
                  : typeof value === "string" &&
                    value.length <= (rule.maxLength || 100000) &&
                    (!rule.enum || rule.enum.includes(value));
      if (!valid) throw Error("Недопустимое значение поля ИИ: " + field);
    }
    if (
      record &&
      Object.keys(record).some((key) =>
        ["source", "id", "workoutId"].includes(key),
      )
    )
      throw Error("ИИ не может менять идентификаторы и связи импорта.");
    if (
      record &&
      (!safeObject(record) ||
        Array.isArray(record) ||
        typeof record !== "object")
    )
      throw Error("Некорректные данные изменения.");
    if (change.collection === "financeAccounts") {
      addAccount(data, record, accountKeys);
      continue;
    }
    if (change.collection === "projectFiles") {
      addProjectFile(data, record, files);
      continue;
    }
    const id = idField === "date" ? change.id || record?.date : change.id;
    const index = rows.findIndex((row) => row[idField] === id);
    if (change.operation === "delete") {
      if (index < 0) throw Error("Запись для удаления не найдена.");
      if (
        change.collection === "projects" &&
        rows[index].system === "unassigned"
      )
        throw Error("Системный раздел задач нельзя удалить.");
      const removed = rows.splice(index, 1)[0];
      if (change.collection === "archiveItems")
        result.covers = result.covers.filter(([key]) => key !== removed.id);
      if (change.collection === "projects") {
        for (const item of [...data.tasks, ...data.events])
          if (item.context === removed.name) item.context = personalProject;
      }
      if (change.collection === "workouts")
        data.events = data.events.filter(
          (item) => item.workoutId !== removed.id,
        );
      continue;
    }
    if (
      change.id !== null &&
      change.id !== undefined &&
      idField === "id" &&
      index < 0
    )
      throw Error("Запись для изменения не найдена.");
    const old = rows[index];
    if (change.collection === "projects" && old?.system === "unassigned")
      throw Error("Системный раздел задач нельзя изменить.");
    const coverRequest =
      change.collection === "archiveItems" &&
      (Object.hasOwn(record, "coverUrl") ||
        Object.hasOwn(record, "coverQuery") ||
        record.coverFile);
    const removeCover =
      coverRequest &&
      Object.hasOwn(record, "coverUrl") &&
      !record.coverUrl &&
      !record.coverQuery &&
      !record.coverFile;
    if (change.collection === "archiveItems") {
      delete record.coverUrl;
      delete record.coverQuery;
      delete record.coverFile;
    }
    const nutritionChanged =
      change.collection === "foodLogs" &&
      ["calories", "protein", "fat", "carbs"].some((key) =>
        Object.hasOwn(record, key),
      );
    const foodTimeChanged =
      change.collection === "foodLogs" && Object.hasOwn(record, "time");
    const foodCalendarDate = foodTimeChanged
      ? record.date ||
        (old && foodRecordDateTime(old).date) ||
        data.selectedDate
      : null;
    record = { ...old, ...record };
    if (foodTimeChanged) {
      setFoodRecordDateTime(record, foodCalendarDate, record.time, data);
    } else if (["foodLogs", "waterLogs"].includes(change.collection)) {
      if (old && record.date !== old.date) delete record.occurredAt;
      stampLifeRecord(record, data, change.collection);
    }
    if (nutritionChanged) {
      // Assistant amounts describe the consumed portion. Keep subsequent edits
      // consistent instead of reopening stale values from an old per-100g label.
      record.nutritionBasis = "portion";
      record.nutritionSource = "estimate";
      record.nutritionBase = Object.fromEntries(
        ["calories", "protein", "fat", "carbs"].map((key) => [
          key,
          record[key],
        ]),
      );
    }
    if (change.collection === "tasks") {
      record.createdDate ||= localDay(new Date());
      record.date ||= "";
    }
    // An answer may leave out what the app knows by itself.
    if (["tasks", "events"].includes(change.collection))
      record.context ||= personalProject;
    if (["tasks", "workouts"].includes(change.collection))
      record.done ??= false;
    if (["projects", "events"].includes(change.collection))
      record.tone ||= "pine";
    if (change.collection === "projects") record.description ??= "";
    if (change.collection === "thoughts") {
      if (!record.body?.trim()) record.body = record.title || "";
      if (!record.title?.trim()) {
        record.title = record.body.trim().split("\n")[0].slice(0, 200);
        record.titleAuto = true;
      }
    }
    if (change.collection === "financeLogs") {
      record.note ??= "";
      record.accountKey =
        accountKeys.get(record.accountKey) || record.accountKey;
      // Banks list a day from the end. Money received that day goes first, or
      // an ordinary purchase would look like one made without money.
      if (!old)
        record.postedAt = posted++ + (record.type === "income" ? 0 : 100000);
    }
    const answer = JSON.parse(change.data);
    if (answer.category && change.collection === "archiveItems")
      record.category = storedCategory(
        "archiveItems",
        answer.category,
        data.archiveCategories,
      );
    if (answer.category && change.collection === "financeLogs")
      record.category = storedCategory(
        "financeLogs",
        answer.category,
        (data.financeCategories || []).map((item) => item.name),
      );
    // The card keeps a list of genres; the model names them in one line.
    if (change.collection === "archiveItems" && answer.genre !== undefined) {
      record.genres = [
        ...new Set(
          String(answer.genre || "")
            .split(/[,;]/)
            .map((name) => name.trim().slice(0, 60))
            .filter(Boolean),
        ),
      ].slice(0, 50);
      delete record.genre;
    }
    // The model names a rating on the scale of the collection, not the scale.
    if (
      change.collection === "archiveItems" &&
      answer.rating &&
      answer.ratingMax === undefined
    )
      record.ratingMax =
        data.uiPreferences?.databaseCollections?.find(
          (c) => c.name === record.category,
        )?.ratingMax || 5;
    // The stage kept for the project would win over the proposed one.
    if (
      change.collection === "tasks" &&
      answer.status !== undefined &&
      answer.status !== old?.status
    ) {
      delete record.workflowStatus;
      delete record.previousWorkflowStatus;
      record.done = answer.done ?? answer.status === "done";
    }
    if (
      ["tasks", "events"].includes(change.collection) &&
      record.context === "Личное"
    )
      record.context = personalProject;
    if (change.collection === "archiveItems" && record.status !== undefined) {
      const config = data.uiPreferences?.databaseCollections?.find(
        (c) => c.name === record.category,
      );
      const supported = config?.statuses?.map((s) => s.id) || [
        "planned",
        "active",
        "done",
      ];
      if (!supported.includes(record.status))
        throw Error("ИИ предложил несуществующий статус коллекции.");
    }
    // The database refuses blank names, and with them every later save.
    const named =
      {
        tasks: ["title"],
        events: ["title"],
        thoughts: ["title", "body"],
        projects: ["name"],
        foodLogs: ["name"],
        workouts: ["name"],
        exercises: ["name"],
        trainingGoals: ["name"],
        archiveItems: ["name", "category"],
        financeLogs: ["category"],
      }[change.collection] || [];
    if (named.some((field) => !String(record[field] ?? "").trim()))
      throw Error(
        "В предложении ИИ не хватает данных. Ничего не изменено: повторите запрос или уточните его.",
      );
    if (idField === "date" && old && record.date !== old.date)
      throw Error("Для смены даты создайте новую запись и удалите прежнюю.");
    if (idField === "id") record.id = old?.id || data.nextId++;
    if (change.collection === "projects" && old && old.name !== record.name) {
      for (const item of [...data.tasks, ...data.events])
        if (item.context === old.name) item.context = record.name;
    }
    if (change.collection === "thoughts") record.context = "Личное";
    if (["sleepLogs", "stepLogs"].includes(change.collection))
      record.manualOverride = true;
    if (change.collection === "trainingGoals") {
      record.history ||= [];
      if (JSON.parse(change.data).current !== undefined)
        record.history.push({ at: Date.now(), value: record.current });
    }
    if (
      change.collection === "archiveItems" &&
      !data.archiveCategories.includes(record.category)
    )
      data.archiveCategories.push(record.category);
    if (index < 0) rows.push(record);
    else rows[index] = record;
    if (change.collection === "archiveItems" && coverRequest) {
      const image = resolvedCovers.get(changeIndex)?.image;
      if (removeCover || image)
        result.covers = result.covers.filter(([key]) => key !== record.id);
      if (image) result.covers.push([record.id, image]);
    }
    if (change.collection === "workouts") {
      const event = data.events.find((item) => item.workoutId === record.id);
      if (event)
        Object.assign(event, {
          title: record.name,
          date: record.date,
          start: record.time,
          end: endTime(record.time, record.duration),
          done: record.done,
        });
      else
        data.events.push({
          id: data.nextId++,
          workoutId: record.id,
          title: record.name,
          date: record.date,
          start: record.time,
          end: endTime(record.time, record.duration),
          done: record.done,
          context: "Личное",
          tone: "pine",
        });
    }
  }
  const accounts = data.uiPreferences?.financeAccounts;
  if (accounts?.length && chosen.some((c) => c.collection === "financeLogs"))
    backdateAccounts(accounts, data.financeLogs, () => data.nextId++);
  const names = new Set();
  for (const goal of data.trainingGoals)
    goal.current = goalState(goal, data.workouts, data).current;
  for (const project of data.projects) {
    if (!project.name?.trim() || names.has(project.name))
      throw Error("Название проекта пустое или уже используется.");
    names.add(project.name);
  }
  const knownContexts = new Set([
    "Личное",
    ...snapshot.data.projects.map((p) => p.name),
    ...snapshot.data.tasks.map((t) => t.context),
    ...snapshot.data.events.map((t) => t.context),
    ...names,
  ]);
  for (const change of chosen.filter(
    (c) =>
      c.operation === "upsert" && ["tasks", "events"].includes(c.collection),
  )) {
    const patch = JSON.parse(change.data);
    if (patch.context && !knownContexts.has(patch.context))
      throw Error(
        "Проект или область «" +
          patch.context +
          "» не существует. Сначала создайте проект.",
      );
  }
  return result;
}
function addAccount(data, record, keys) {
  const accounts = ((data.uiPreferences ||= {}).financeAccounts ||= []),
    known = namedAccount(accounts, record);
  if (known) {
    keys.set(record.key, known.key);
    return;
  }
  if (
    !record.name?.trim() ||
    !/^[A-Z]{3}$/.test(record.currency || "") ||
    !record.from
  )
    throw Error(
      "В предложении ИИ не хватает данных. Ничего не изменено: повторите запрос или уточните его.",
    );
  if (accounts.length >= 100) throw Error("Можно добавить до 100 счетов.");
  const account = {
    key: crypto.randomUUID(),
    name: record.name.trim(),
    currency: record.currency,
    opening: 0,
    from: record.from,
  };
  keys.set(record.key, account.key);
  accounts.push(account);
  setOpening(
    data.financeLogs,
    account,
    Math.round((record.opening || 0) * 100) / 100,
    () => data.nextId++,
  );
}
/** The balance of an account at the end of a day, in the same exact cents. */
export function balanceOn(data, account, day) {
  let cents = 0;
  for (const row of data.financeLogs) {
    if (row.legacyFinance || row.date > day) continue;
    const amount = Math.round(row.amount * 100);
    if (row.toAccountKey === account.key) cents += amount;
    else if (row.accountKey === account.key)
      cents += row.type === "income" ? amount : -amount;
  }
  return cents / 100;
}
export const materialCategory = "@project-materials";
function addProjectFile(data, record, files) {
  const file = files.get(record.file),
    project = data.projects.find((row) => sameName(row.name, record.project));
  if (!file) throw Error("ИИ назвал файл, которого нет в сообщении.");
  if (!project)
    throw Error(
      "Проект «" +
        (record.project || "") +
        "» не существует. Сначала создайте проект.",
    );
  const attached = data.archiveItems.some(
    (item) =>
      project.materialIds?.includes(item.id) &&
      item.attachments?.some((row) =>
        file.hash ? row.hash === file.hash : row.data === file.data,
      ),
  );
  if (attached) return;
  const item = {
    id: data.nextId++,
    name: String(record.title || file.name)
      .trim()
      .slice(0, 200),
    category: materialCategory,
    date: localDay(new Date()),
    rating: null,
    review: record.note || "",
    kind: "material",
    status: "planned",
    statusPhase: "planned",
    originProjectId: project.id,
    attachments: [
      file.hash
        ? { name: file.name, size: file.size, hash: file.hash }
        : { name: file.name, size: file.size, data: file.data },
    ],
  };
  data.archiveItems.push(item);
  project.materialIds = [...(project.materialIds || []), item.id];
}
function endTime(start, duration) {
  const [h, m] = String(start).split(":").map(Number),
    end = h * 60 + m + Number(duration);
  if (!Number.isFinite(end) || end > 1439)
    throw Error("Тренировка выходит за пределы дня.");
  return (
    String(Math.floor(end / 60)).padStart(2, "0") +
    ":" +
    String(end % 60).padStart(2, "0")
  );
}
export function ratingParts(value) {
  return Array.from({ length: 5 }, (_, index) =>
    Math.max(0, Math.min(1, (Number(value) || 0) - index)),
  );
}
export function financeCategoryName(name) {
  const clean = String(name || "").trim();
  const known = {
    питание: "Еда",
    еда: "Еда",
    транспорт: "Транспорт",
    дом: "Дом",
    здоровье: "Здоровье",
    покупки: "Покупки",
    подарки: "Подарки",
    другое: "Другое",
  };
  const key = clean.toLocaleLowerCase("ru");
  return Object.hasOwn(known, key) ? known[key] : clean || "Другое";
}
export function financialSummary(rows, month, currency) {
  const items = rows.filter(
    (row) =>
      !row.legacyFinance &&
      inFinancePeriod(month, row.date) &&
      row.currency === currency,
  );
  const income = items
    // Money that was there before the first day is not earned this month.
    .filter((row) => row.type === "income" && !row.openingCredit)
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  const expenses = items
    .filter((row) => row.type === "expense")
    .reduce((sum, row) => sum + Math.round(row.amount * 100), 0);
  const categories = new Map();
  for (const row of items.filter((row) => row.type === "expense")) {
    const category = financeCategoryName(row.category);
    categories.set(
      category,
      (categories.get(category) || 0) + Math.round(row.amount * 100),
    );
  }
  return {
    items,
    income: income / 100,
    expenses: expenses / 100,
    balance: (income - expenses) / 100,
    categories: [...categories].sort((a, b) => b[1] - a[1]),
  };
}
export function importRows(payload, kind, provider, source) {
  if (!payload || typeof payload !== "object")
    throw Error("Сервис должен вернуть JSON со списком записей.");
  const rows = Array.isArray(payload)
    ? payload
    : payload.items ||
      payload.results ||
      (Array.isArray(payload.data) ? payload.data : payload.data?.[kind]) ||
      payload[kind];
  if (!Array.isArray(rows) || rows.length > 10000)
    throw Error("Сервис должен вернуть список до 10 000 записей.");
  const result = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object" || !safeObject(raw))
      throw Error("Некорректная запись источника.");
    const properties = raw.properties || {},
      get = (type) =>
        Object.values(properties).find((value) => value?.type === type),
      rich = (value) =>
        value?.map((t) => t.plain_text || t.text?.content || "").join(""),
      title = String(
        raw.title ||
          raw.name ||
          raw.summary ||
          rich(get("title")?.title) ||
          "Без названия",
      ),
      description = String(
        raw.description ||
          raw.body ||
          raw.review ||
          rich(get("rich_text")?.rich_text) ||
          "",
      ),
      date =
        raw.date ||
        get("date")?.date?.start ||
        raw.start?.dateTime ||
        raw.start?.date,
      sourceId = raw.id ?? raw.uid ?? raw.url;
    if (
      !["string", "number"].includes(typeof sourceId) ||
      (typeof sourceId === "number" && !Number.isFinite(sourceId)) ||
      !String(sourceId).trim()
    ) {
      result.push({ skip: true, title, reason: "Нет стабильного ID записи" });
      continue;
    }
    const metadata = {
      provider,
      connection: source,
      id: String(sourceId),
      etag: raw.etag || null,
      ...(raw.eventId ? { eventId: raw.eventId } : {}),
    };
    if (raw.status === "cancelled" || raw.in_trash || raw.archived) {
      result.push({ kind, remove: true, source: metadata, title });
      continue;
    }
    let target = kind,
      record;
    const dated = String(date || localDay()).slice(0, 10),
      status =
        (typeof raw.status === "string" ? raw.status : raw.status?.name) ||
        get("status")?.status?.name ||
        get("select")?.select?.name,
      done =
        raw.done === true ||
        get("checkbox")?.checkbox === true ||
        /^(done|complete|completed|готово|выполнено|завершено)$/i.test(
          status || "",
        );
    if (kind === "projects")
      record = { name: title, description, tone: raw.tone || "pine" };
    if (kind === "tasks")
      record = {
        title,
        description,
        date: dated,
        context: raw.context || "Личное",
        done,
      };
    if (kind === "thoughts")
      record = {
        title,
        body: description || title,
        date: dated,
        context: "Личное",
      };
    if (kind === "archiveItems")
      record = {
        name: title,
        review: description,
        category: raw.category || "Импорт",
        date: dated,
        rating: raw.rating ?? null,
      };
    const timedTask =
      kind === "tasks" && (raw.time || String(date).includes("T"));
    if (kind === "events" || timedTask) {
      const start =
          raw.start?.dateTime ||
          (typeof raw.start === "string"
            ? raw.date + "T" + raw.start
            : raw.time
              ? dated + "T" + raw.time
              : date),
        end =
          raw.end?.dateTime ||
          (typeof raw.end === "string"
            ? raw.date + "T" + raw.end
            : get("date")?.date?.end);
      if (!start || !String(start).includes("T")) {
        target = "tasks";
        record = {
          title,
          description,
          date: dated,
          context: raw.context || "Личное",
          done,
        };
        if (raw.end?.date) record.calendarEndDate = raw.end.date;
      } else {
        const from = new Date(start),
          until = end
            ? new Date(end)
            : new Date(from.valueOf() + (Number(raw.duration) || 30) * 60000);
        if (
          !Number.isFinite(from.valueOf()) ||
          !Number.isFinite(until.valueOf()) ||
          until <= from
        ) {
          result.push({ skip: true, title, reason: "Некорректная дата" });
          continue;
        }
        target = "events";
        if (localDay(from) !== localDay(until)) {
          let cursor = new Date(from);
          let count = 0;
          while (cursor < until) {
            if (++count > 366)
              throw Error("Событие длиннее года: сократите период импорта.");
            const day = localDay(cursor),
              next = new Date(cursor);
            next.setDate(next.getDate() + 1);
            next.setHours(0, 0, 0, 0);
            const partEnd = until < next ? localTime(until) : "23:59";
            if (localTime(cursor) < partEnd)
              result.push({
                kind: "events",
                title,
                record: {
                  title,
                  description,
                  date: day,
                  start: localTime(cursor),
                  end: partEnd,
                  context: raw.context || "Личное",
                  tone: raw.tone || "winter",
                  done,
                  source: {
                    ...metadata,
                    id: metadata.id + "#" + day,
                    remoteId: metadata.id,
                    multiDay: true,
                  },
                },
              });
            cursor = next;
          }
          continue;
        }
        record = {
          title,
          description,
          date: localDay(from),
          start: localTime(from),
          end: localTime(until),
          context: raw.context || "Личное",
          tone: raw.tone || "winter",
          done,
        };
      }
    }
    if (!record) throw Error("Неизвестная категория импорта.");
    record.source = metadata;
    result.push({ kind: target, record, title });
  }
  return result;
}
export function mergeImport(snapshot, rows) {
  const next = structuredClone(snapshot),
    counts = { added: 0, updated: 0, conflicts: 0, removed: 0 };
  for (const entry of rows) {
    if (entry.skip) continue;
    const source = entry.source || entry.record.source;
    const locate = (item) =>
      item.source?.provider === source.provider &&
      (source.provider === "notion" ||
        item.source?.connection === source.connection) &&
      (item.source?.id === source.id ||
        (entry.remove && item.source?.remoteId === source.id));
    if (entry.remove) {
      for (const name of ["events", "tasks"].includes(entry.kind)
        ? ["events", "tasks"]
        : [entry.kind]) {
        const list = next.data[name] || [];
        for (let index = list.length - 1; index >= 0; index--) {
          const previous = list[index];
          if (!locate(previous)) continue;
          if (
            previous.source.signature &&
            signature(previous) !== previous.source.signature
          ) {
            counts.conflicts++;
            continue;
          }
          list.splice(index, 1);
          counts.removed++;
        }
      }
      continue;
    }
    const list = next.data[entry.kind],
      record = structuredClone(entry.record),
      previous = list.find(locate);
    if (
      previous &&
      previous.source.signature &&
      signature(previous) !== previous.source.signature
    ) {
      counts.conflicts++;
      continue;
    }
    if (entry.kind === "archiveItems")
      record.category = storedCategory(
        "archiveItems",
        record.category,
        next.data.archiveCategories,
      );
    record.id = previous?.id || next.data.nextId++;
    record.source.signature = signature(record);
    if (previous) {
      Object.assign(previous, record);
      counts.updated++;
    } else {
      list.push(record);
      counts.added++;
    }
    if (
      entry.kind === "archiveItems" &&
      !next.data.archiveCategories.includes(record.category)
    )
      next.data.archiveCategories.push(record.category);
  }
  // The database refuses a picture whose record was removed.
  next.covers = next.covers.filter(([id]) =>
    next.data.archiveItems.some((item) => item.id === id),
  );
  return { snapshot: next, counts };
}
export function signature(record) {
  const { id, source, ...fields } = record;
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(fields).sort(([a], [b]) => a.localeCompare(b)),
    ),
  );
}
export function localDay(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}
export function localTime(date) {
  return (
    String(date.getHours()).padStart(2, "0") +
    ":" +
    String(date.getMinutes()).padStart(2, "0")
  );
}
/** A creation date and the calendar selection do not imply an appointment. */
export function dueToday(data, now = new Date()) {
  const today = localDay(now),
    timed = (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value || "");
  return [
    ...(data.tasks || []).map((item) => ({ kind: "task", item })),
    ...(data.events || []).map((item) => ({ kind: "event", item })),
  ]
    .filter(({ item }) => item.date === today && timed(item.start || item.time))
    .sort(
      (a, b) =>
        Number(Boolean(a.item.done)) - Number(Boolean(b.item.done)) ||
        (a.item.start || a.item.time).localeCompare(
          b.item.start || b.item.time,
        ),
    );
}

export const personalProject = "Задачи без проекта";
// Name used up to 0.4.56; kept so older documents, backups and synced
// devices are migrated instead of rejected.
export const legacyPersonalProject = "Задачи без проекта и даты";
export const personalProjectDescription =
  "Дату выполнения можно назначить позже.";
/** Records of no project; older documents have other names for that list. */
export function withoutProject(context) {
  return (
    !context ||
    ["Личное", legacyPersonalProject, personalProject].includes(context)
  );
}
export function taskDay(item) {
  return item.date || (withoutProject(item.context) ? item.createdDate : "");
}
/**
 * Unfinished work from earlier days. Timed entries are offered for a week only:
 * nobody ticks every past meeting. A repeat is skipped when its next occurrence
 * already exists, and workouts and imported calendars keep their own dates.
 */
export function overdueItems(data, today) {
  const weekAgo = new Date(today + "T12:00:00");
  weekAgo.setDate(weekAgo.getDate() - 7);
  const pad = (value) => String(value).padStart(2, "0"),
    oldest =
      weekAgo.getFullYear() +
      "-" +
      pad(weekAgo.getMonth() + 1) +
      "-" +
      pad(weekAgo.getDate());
  const series = (item) => item.repeatKey || item.seriesId;
  const pick = (kind, rows) => {
    const last = new Map();
    for (const row of rows)
      if (series(row) && row.date > (last.get(series(row)) || ""))
        last.set(series(row), row.date);
    return rows
      .map((item) => ({
        kind,
        item,
        day: kind === "task" ? taskDay(item) : item.date,
      }))
      .filter(
        ({ item, day }) =>
          day &&
          day < today &&
          !item.done &&
          !item.workoutId &&
          !item.source &&
          (kind === "task" || day >= oldest) &&
          !(series(item) && last.get(series(item)) > item.date),
      );
  };
  return [
    ...pick("task", data.tasks || []),
    ...pick("event", data.events || []),
  ].sort(
    (a, b) =>
      b.day.localeCompare(a.day) ||
      (a.item.start || "").localeCompare(b.item.start || ""),
  );
}
export function homeItems(data, day) {
  return [
    ...(data.tasks || [])
      .filter((item) => taskDay(item) === day)
      .map((item) => ({ kind: "task", item })),
    ...(data.events || [])
      .filter((item) => item.date === day)
      .map((item) => ({ kind: "event", item })),
  ].sort(
    (a, b) =>
      Number(Boolean(a.item.done)) - Number(Boolean(b.item.done)) ||
      (a.item.start || a.item.time || "99:99").localeCompare(
        b.item.start || b.item.time || "99:99",
      ) ||
      (a.item.order || a.item.id) - (b.item.order || b.item.id),
  );
}
import { inFinancePeriod } from "./finance-period.js";

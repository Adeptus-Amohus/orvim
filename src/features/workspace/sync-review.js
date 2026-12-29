import { comparisonWords } from "./english-labels.js";
import { personalProject } from "./changes.js";
import { numberFormat } from "./formatters.js";
import { recordField, recordHeading, recordWords } from "./record-words.js";
import { clockText } from "./regional-format.js";

const collections = [
  "projects",
  "tasks",
  "events",
  "thoughts",
  "checkins",
  "sleepLogs",
  "foodLogs",
  "waterLogs",
  "workouts",
  "trainingGoals",
  "archiveItems",
  "savedMeals",
  "taskTemplates",
  "financeLogs",
  "exercises",
  "stepLogs",
  "recoveryLogs",
  "weightLogs",
  "illnessLogs",
  "nutrientLogs",
];
const labels = {
  "@settings": "Настройки",
  projects: "Проекты",
  tasks: "Задачи",
  events: "Расписание",
  thoughts: "Мысли",
  checkins: "Самочувствие",
  sleepLogs: "Сон",
  foodLogs: "Питание",
  waterLogs: "Вода",
  workouts: "Тренировки",
  trainingGoals: "Цели",
  archiveItems: "База данных",
  savedMeals: "Мои блюда",
  taskTemplates: "Шаблоны",
  financeLogs: "Финансы",
  exercises: "Упражнения",
  stepLogs: "Шаги",
  recoveryLogs: "Восстановление",
  weightLogs: "Вес тела",
  illnessLogs: "Болезнь и восстановление",
  nutrientLogs: "Витамины и минералы",
  "@categories": "Коллекции",
  "@financeCategories": "Категории финансов",
  "@financeAccounts": "Счета",
  "@financeBudgets": "Бюджеты",
};
function clean(row) {
  if (!row) return null;
  return Object.fromEntries(
    Object.entries(row)
      .filter(
        ([key, value]) => value != null && !["id", "_syncId"].includes(key),
      )
      .sort(([a], [b]) => a.localeCompare(b)),
  );
}
const settingLabels = {
  foodTarget: "Дневная цель калорий",
  waterTarget: "Дневная цель воды",
  financeCurrency: "Валюта финансов",
  lifePreferences: "Мой учёт",
};
export function syncConflictTitle(conflict) {
  return conflict.collection === "@settings"
    ? settingLabels[conflict.uid] || "Настройка приложения"
    : conflict.title || labels[conflict.collection] || "Запись";
}
export function syncConflictValue(conflict, value) {
  if (value == null) return "Не задано";
  if (conflict.collection === "@settings") {
    if (conflict.uid === "lifePreferences" && typeof value === "object")
      return (
        "Начало дня: " +
        clockText(
          value.personalDay?.enabled ? value.personalDay.start : "00:00",
        ) +
        " · Вода: " +
        (value.nutrition?.water === false ? "выкл." : "вкл.") +
        " · Калории: " +
        (value.nutrition?.calories === false ? "выкл." : "вкл.") +
        " · БЖУ: " +
        (value.nutrition?.macros === false ? "выкл." : "вкл.") +
        " · Витамины: " +
        (value.nutrition?.micronutrients ? "вкл." : "выкл.") +
        " · Вес: " +
        (value.weight ? "вкл." : "выкл.") +
        " · Болезнь: " +
        (value.illness ? "вкл." : "выкл.") +
        " · Целей веществ: " +
        (value.nutrientTargets?.length || 0)
      );
    if (conflict.uid === "foodTarget")
      return Number(value) === 0
        ? "Цель не задана"
        : String(value) + " ккал в день";
    if (conflict.uid === "waterTarget") return String(value) + " мл в день";
  }
  return (typeof value === "string" ? value : JSON.stringify(value)).slice(
    0,
    500,
  );
}
/** The app's own words among the person's: the translator skips such texts. */
export function syncWords(ctx, text) {
  return ctx.translate(
    text,
    text
      .split(/( · |: )/)
      .map((part, index) =>
        index % 2 ? part : comparisonWords[part] || ctx.appWords(part),
      )
      .join(""),
  );
}
const settingText = (ctx, uid, value) =>
  syncWords(
    ctx,
    syncConflictValue({ collection: "@settings", uid }, value).replace(
      /^\d+(?= )/,
      (amount) => numberFormat(ctx.displayLocale()).format(Number(amount)),
    ),
  );
/** A setting line by line: "Начало дня: 05:00", or one line under its name. */
function settingWords(ctx, uid, value) {
  return settingText(ctx, uid, value)
    .split(" · ")
    .map((line, order) => {
      const [label, ...rest] = line.split(": ");
      return rest.length
        ? { id: label, order, label, value: rest.join(": ") }
        : {
            id: uid,
            order,
            label: syncWords(ctx, settingLabels[uid] || uid),
            value: line,
          };
    });
}
/** The same fields of both versions; what differs comes first. */
function comparedWords(ctx, change) {
  const told = ["before", "after"].map((side) => {
    const row = change[side];
    if (!row) return new Map();
    const words =
      change.collection === "@settings"
        ? settingWords(ctx, change.key.slice("@settings/".length), row.value)
        : recordWords(
            ctx,
            change.collection,
            row,
            change.sources?.[side] || ctx.snapshotData(),
          );
    return new Map(words.map((line) => [line.id, line]));
  });
  return [...new Map([...told[0], ...told[1]]).values()]
    .map(({ id, order, label }) => {
      const [before, after] = told.map((lines) => lines.get(id)?.value || "");
      return {
        order,
        label,
        before,
        after,
        differs: Boolean(change.before && change.after && before !== after),
      };
    })
    .sort((a, b) => Number(b.differs) - Number(a.differs) || a.order - b.order);
}
const changeHeading = (ctx, change) =>
  (change.collection === "@settings"
    ? syncWords(ctx, change.title)
    : recordHeading(ctx, change.collection, change.before || change.after)) ||
  change.title;
/** What the devices disagree about, in the words of the interface. */
export function conflictWords(ctx, conflict, data = ctx.snapshotData()) {
  const { collection, uid, field } = conflict,
    both = [conflict.kept, conflict.alternative],
    told = (title, name, values) => ({
      title,
      field: name,
      values: values.map((value) => value || syncWords(ctx, "Не задано")),
    });
  if (collection === "@settings")
    return told(
      syncWords(ctx, syncConflictTitle(conflict)),
      "",
      both.map((value) => settingText(ctx, uid, value)),
    );
  const section = syncWords(ctx, labels[collection] || "Запись"),
    // Sleep, steps and check-ins are known by their moment, not by a key.
    [, moment] = /^natural-\w+-"?([^"]+)"?$/.exec(uid) || [],
    // Collections, accounts and budgets travel whole, records field by field.
    whole = collection.startsWith("@") && !field.startsWith("_"),
    rows = both.map((value) =>
      collection === "@categories"
        ? { name: uid, config: value }
        : whole
          ? value
          : null,
    ),
    row = whole
      ? rows.find(Boolean)
      : (data[collection] || []).find((item) => item._syncId === uid) ||
        (moment &&
          (collection === "checkins"
            ? { at: Number(moment) }
            : { date: moment })),
    name =
      conflict.title && conflict.title !== collection
        ? conflict.title
        : row
          ? recordHeading(ctx, collection, row)
          : "",
    title = [section, name].filter(Boolean).join(" · ");
  if (field === "_deleted")
    return told(
      title,
      ctx.translate("Удаление", "Deletion"),
      both.map((deleted) =>
        deleted
          ? ctx.translate("Запись удалена", "Entry deleted")
          : ctx.translate("Запись сохранена", "Entry kept"),
      ),
    );
  if (field === "_cover")
    return told(
      title,
      ctx.translate("Обложка", "Cover"),
      both.map((cover) => cover || ctx.translate("Без обложки", "No cover")),
    );
  if (field === "_projectRef")
    return told(
      title,
      ctx.translate("Проект", "Project"),
      both.map((project) =>
        recordHeading(
          ctx,
          "projects",
          (data.projects || []).find((item) => item._syncId === project) || {
            system: "unassigned",
            name: personalProject,
          },
        ),
      ),
    );
  if (whole)
    return told(
      title,
      "",
      rows.map(
        (item) =>
          item &&
          recordWords(ctx, collection, item, data)
            .map((line) => line.label + ": " + line.value)
            .join(" · "),
      ),
    );
  const fields = both.map((value) =>
    recordField(ctx, collection, field, value, row || {}, data),
  );
  return told(
    title,
    fields[0].label,
    fields.map((line) => line.value),
  );
}
/** A value to choose from; a cover is chosen by its picture. */
export function conflictValue(ctx, value) {
  const picture = /^data:image\//.test(value),
    node = ctx.make(
      picture ? "img" : "span",
      picture ? "sync-review-cover" : "",
      picture ? "" : value,
    );
  if (picture) {
    node.src = value;
    node.alt = ctx.translate("Обложка", "Cover");
  } else node.dataset.userContent = "true";
  return node;
}
/** The name the app gave a device follows the language, an own one does not. */
export const deviceName = (ctx, name) =>
  ({
    Телефон: ctx.translate("Телефон", "Phone"),
    ПК: ctx.translate("ПК", "PC"),
    "Orvim · ПК": ctx.translate("Orvim · ПК", "Orvim · PC"),
  })[name] || name;
export function syncDifferences(local, incoming, conflicts = []) {
  const changes = [],
    conflictsOf = new Map();
  for (const conflict of conflicts) {
    const key = conflict.collection + "/" + conflict.uid;
    if (!conflictsOf.has(key)) conflictsOf.set(key, []);
    conflictsOf.get(key).push(conflict);
  }
  function compare(collection, before, after, uid, title) {
    const key = collection + "/" + uid,
      related = conflictsOf.get(key) || [];
    if (
      !related.length &&
      JSON.stringify(clean(before)) === JSON.stringify(clean(after))
    )
      return;
    changes.push({
      key,
      collection,
      label: labels[collection],
      before,
      after,
      // Where the names of accounts, projects and stages come from.
      sources: { before: local.data, after: incoming.data },
      title:
        title ||
        before?.title ||
        after?.title ||
        before?.name ||
        after?.name ||
        before?.date ||
        after?.date ||
        uid,
      type: related.length
        ? "Конфликт"
        : before
          ? after
            ? "Изменение"
            : "Удаление"
          : "Новая запись",
      conflicts: related,
    });
  }
  for (const collection of collections) {
    const key = (row) => row._syncId ?? row.id ?? row.at ?? row.date;
    const a = new Map(
        (local.data[collection] || []).map((row) => [key(row), row]),
      ),
      b = new Map(
        (incoming.data[collection] || []).map((row) => [key(row), row]),
      );
    for (const uid of new Set([...a.keys(), ...b.keys()]))
      compare(collection, a.get(uid), b.get(uid), uid);
  }
  for (const key of [
    "waterTarget",
    "foodTarget",
    "financeCurrency",
    "lifePreferences",
  ])
    compare(
      "@settings",
      { value: local.data[key] },
      { value: incoming.data[key] },
      key,
      settingLabels[key],
    );
  for (const [collection, field] of [
    ["@categories", "archiveCategories"],
    ["@financeCategories", "financeCategories"],
  ]) {
    const value = (doc) =>
      new Map(
        (doc.data[field] || []).map((item) =>
          typeof item === "string"
            ? [
                item,
                {
                  name: item,
                  config: doc.data.uiPreferences?.databaseCollections?.find(
                    (c) => c.name === item,
                  ),
                },
              ]
            : [item.name, item],
        ),
      );
    const a = value(local),
      b = value(incoming);
    for (const key of new Set([...a.keys(), ...b.keys()]))
      compare(collection, a.get(key), b.get(key), key, key);
  }
  for (const [collection, field, key] of [
    ["@financeAccounts", "financeAccounts", (row) => row.key],
    [
      "@financeBudgets",
      "financeBudgets",
      (row) => row.currency + ":" + row.category,
    ],
  ]) {
    const [a, b] = [local, incoming].map(
      (doc) =>
        new Map(
          (doc.data.uiPreferences?.[field] || []).map((row) => [key(row), row]),
        ),
    );
    for (const uid of new Set([...a.keys(), ...b.keys()]))
      compare(collection, a.get(uid), b.get(uid), uid);
  }
  // What would disappear is seen first, not on the fifth page.
  return changes.sort((a, b) => removal(b) - removal(a));
}
const removal = (change) => Number(Boolean(change.before && !change.after));
export function installSyncReview(ctx, ui) {
  const { make, action } = ctx,
    form = ui.dialog("sync-review-dialog", "Сравнение устройств"),
    list = make("div", "sync-review-list"),
    status = make("p", "connection-status");
  let review = null;
  const choices = new Map();
  const both = new Map();
  const decisions = new Set();
  function updateApply() {
    apply.disabled = Boolean(
      review?.transport === "file" &&
      review.changes.some((c) => c.conflicts.length && !decisions.has(c.key)),
    );
    if (apply.disabled)
      status.textContent = "Выберите версию для каждой записи с различиями.";
    else status.textContent = "";
  }
  form.append(
    make(
      "p",
      "aux-note",
      "Изменения ещё не применены. Выберите для каждой записи версию с другого устройства или оставьте локальную.",
    ),
    list,
    status,
  );
  const apply = action(
    "Применить выбранное",
    () => {
      if (!review) return;
      apply.disabled = true;
      window.dispatchEvent(
        new CustomEvent("life-os:lan-action", {
          detail: {
            operation: "review",
            args: {
              rejected: [...choices]
                .filter(([, accept]) => !accept.checked)
                .map(([key]) => key),
              both: [...both]
                .filter(([, choice]) => choice.checked)
                .map(([key]) => key),
            },
          },
        }),
      );
    },
    "button button-primary",
  );
  form.append(apply);
  form.onsubmit = (event) => event.preventDefault();
  function open(value, page = 0, preserve = false) {
    review = value;
    if (!preserve) {
      choices.clear();
      both.clear();
      decisions.clear();
    }
    list.replaceChildren();
    status.textContent = "";
    apply.disabled = false;
    const pageSize = 50,
      start = page * pageSize,
      removed = value.changes.filter(removal).length;
    if (removed) {
      const warning = make(
        "p",
        "sync-review-removed",
        ctx.translate(
          "С этого устройства исчезнет записей: " +
            removed +
            ". Они первые в списке. Чтобы оставить запись, снимите с неё отметку.",
          "Records that will disappear from this device: " +
            removed +
            ". They come first in the list. Clear the check mark to keep one.",
        ),
      );
      warning.setAttribute("role", "alert");
      list.append(warning);
    }
    if (value.changes.length > pageSize)
      list.append(
        make(
          "p",
          "aux-note",
          `Записи ${start + 1}–${Math.min(start + pageSize, value.changes.length)} из ${value.changes.length}`,
        ),
      );
    for (const change of value.changes.slice(start, start + pageSize)) {
      const item = make("section", "sync-review-object"),
        heading = make(
          "h3",
          "",
          [change.type, change.label, changeHeading(ctx, change)].join(" · "),
        ),
        choice = make("label", "sync-review-choice"),
        checkbox = make("input");
      checkbox.type = "checkbox";
      checkbox.checked = choices.get(change.key)?.checked ?? true;
      choices.set(change.key, checkbox);
      choice.append(checkbox, make("span", "", "Принять с другого устройства"));
      item.append(
        heading,
        make(
          "small",
          "",
          "Источник: " +
            (deviceName(ctx, value.source?.[change.key] || value.hostName) ||
              "другое устройство"),
        ),
        choice,
      );
      const fileConflict =
        value.transport === "file" && change.conflicts.length > 0;
      if (fileConflict) {
        choice.hidden = true;
        if (decisions.has(change.key))
          item.dataset.fileChoice = checkbox.checked ? "incoming" : "local";
        const versions = make("div", "connection-actions");
        const choose = (incoming) => {
          checkbox.checked = incoming;
          decisions.add(change.key);
          checkbox.dispatchEvent(new Event("change", { bubbles: true }));
          item.dataset.fileChoice = incoming ? "incoming" : "local";
          updateApply();
        };
        versions.append(
          action("Оставить на этом устройстве", () => choose(false), "button"),
          action("Использовать из файла", () => choose(true), "button"),
        );
        item.append(versions);
      }
      if (
        change.before &&
        change.after &&
        ["tasks", "events", "thoughts", "archiveItems"].includes(
          change.collection,
        )
      ) {
        const label = make("label", "sync-review-choice"),
          keep = make("input");
        keep.type = "checkbox";
        keep.checked = both.get(change.key)?.checked ?? false;
        label.append(
          keep,
          make("span", "", "Сохранить локальную версию отдельной копией"),
        );
        both.set(change.key, keep);
        item.append(label);
      }
      checkbox.onchange = () => {
        const keep = both.get(change.key);
        if (keep) {
          keep.disabled = !checkbox.checked;
          if (!checkbox.checked) keep.checked = false;
        }
        if (
          !checkbox.checked &&
          change.collection === "projects" &&
          !change.before &&
          change.after
        ) {
          for (const related of value.changes.filter(
            (c) =>
              !c.before &&
              ["tasks", "events"].includes(c.collection) &&
              c.after?.context === change.after.name,
          )) {
            const choice = choices.get(related.key);
            if (choice) choice.checked = false;
            else choices.set(related.key, { checked: false });
          }
          status.textContent =
            "Новый проект отклонён вместе с его новыми задачами.";
        }
      };
      const columns = make("div", "sync-review-columns"),
        lines = comparedWords(ctx, change);
      for (const [side, title] of [
        ["before", "На этом устройстве"],
        ["after", value.transport === "file" ? "Из файла" : "После принятия"],
      ]) {
        const column = make("div"),
          version = make("div", "sync-review-version");
        version.dataset.userContent = "true";
        for (const line of lines) {
          if (!line[side] && !line.differs) continue;
          const text = make("p", line.differs ? "is-different" : "");
          text.append(make("span", "", line.label + ": "));
          if (/^#[0-9a-f]{6}$/i.test(line[side])) {
            const color = make("i", "sync-review-color");
            color.style.backgroundColor = line[side];
            color.setAttribute("role", "img");
            color.setAttribute("aria-label", line[side]);
            text.append(color);
          } else text.append(line[side] || "—");
          version.append(text);
        }
        if (!change[side])
          version.append(make("p", "", syncWords(ctx, "Запись отсутствует")));
        column.append(make("strong", "", title), version);
        columns.append(column);
      }
      item.append(columns);
      if (change.before && change.after && !lines.some((line) => line.differs))
        item.append(
          make(
            "p",
            "aux-note",
            "Содержание одинаковое. Отличаются только служебные отметки программы.",
          ),
        );
      for (const conflict of value.transport === "file"
        ? []
        : change.conflicts) {
        const box = make("div", "lan-conflict"),
          words = conflictWords(ctx, conflict);
        box.append(
          make(
            "strong",
            "",
            words.field ? "Различается: " + words.field : words.title,
          ),
        );
        for (const [index, text] of words.values.entries()) {
          const choice = make("div", "lan-conflict-choice");
          choice.append(
            conflictValue(ctx, text),
            action("Использовать это значение", () =>
              window.dispatchEvent(
                new CustomEvent("life-os:lan-action", {
                  detail: {
                    operation: "resolve",
                    args: { id: conflict.id, alternative: index === 1 },
                  },
                }),
              ),
            ),
          );
          box.append(choice);
        }
        item.append(box);
      }
      list.append(item);
    }
    if (value.changes.length > pageSize) {
      const pages = make("div", "connection-actions sync-review-pages"),
        previous = action("Назад", () => open(value, page - 1, true), "button"),
        next = action("Далее", () => open(value, page + 1, true), "button");
      previous.disabled = page === 0;
      next.disabled = start + pageSize >= value.changes.length;
      pages.append(
        previous,
        make(
          "span",
          "aux-note",
          `${page + 1} / ${Math.ceil(value.changes.length / pageSize)}`,
        ),
        next,
      );
      list.append(pages);
    }
    updateApply();
    if (!preserve) ctx.openDialog("sync-review-dialog");
    else form.scrollTop = 0;
    ctx.fitDialog();
  }
  const listener = (event) => {
    const detail = event.detail;
    if (Object.hasOwn(detail, "review")) {
      review = detail.review;
      if (review && (!form.closest(".overlay").hidden || detail.openFileReview))
        open(review);
    }
    if (detail.reviewError) {
      status.textContent = detail.reviewError;
      apply.disabled = false;
    }
    if (detail.reviewApplied) {
      if (!form.closest(".overlay").hidden) ctx.closeDialog();
      review = null;
    }
  };
  window.addEventListener("life-os:lan-status", listener);
  return {
    open: () => review && open(review),
    dispose: () => window.removeEventListener("life-os:lan-status", listener),
  };
}

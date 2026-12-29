import { installBackdropClose } from "./backdrop-close.js";
import { installProjectWorkflow } from "./project-workflow.js";
import { currencyCodes, dateFormat, moneyText } from "./formatters.js";
import { localTime } from "./changes.js";
import { clockText, currentRegion } from "./regional-format.js";
import {
  backdateAccounts,
  ledgerError,
  migrateFinance,
  openingAmount,
  setOpening,
} from "./finance-ledger.js";
import { parseAmount, plainAmount } from "./amount.js";
import { revealInDialog } from "./interactions.js";
import { inFinancePeriod } from "./finance-period.js";
import { installFinanceJournal } from "./finance-journal.js";
import { stampLifeRecord, lifeSettings } from "./life-tracking-model.js";
import { searchable } from "./search-highlight.js";
import {
  foodNumbers,
  foodPortion,
  accountBalances,
} from "./experience-model.js";

export function installExperience(ctx) {
  let financeJournal = null;
  const { $, make, action, listen, extraState: state } = ctx;
  const labels = {
    Порция: ["Portion"],
    "На 100 г": ["Per 100 g"],
    "Вес порции, г": ["Portion weight, g"],
    Недавнее: ["Recent"],
    "Повторить вчера": ["Copy from yesterday"],
    "Добавить выбранное": ["Add selected"],
    "Источник данных": ["Data source"],
    "Моя запись": ["My entry"],
    "С этикетки": ["From a label"],
    "Примерная оценка": ["Estimate"],
    "Приём пищи": ["Meal"],
    "Без разделения": ["Unspecified"],
    Завтрак: ["Breakfast"],
    Обед: ["Lunch"],
    Ужин: ["Dinner"],
    Перекус: ["Snack"],
    "Следующая задача": ["Next task"],
    Список: ["List"],
    Таблица: ["Table"],
    "Найти в проекте": ["Search this project"],
    "Найти задачу": ["Find a task"],
    "Очистить поиск": ["Clear search"],
    "Связанные мысли": ["Related thoughts"],
    "Что происходило · по желанию": ["What was going on · optional"],
    Работа: ["Work"],
    Общение: ["Social time"],
    Боль: ["Pain"],
    Отдых: ["Rest"],
    "Свои метки через запятую": ["Custom tags, separated by commas"],
    "История дня": ["Day history"],
    "Записей за этот день пока нет.": ["No records for this day yet."],
    "Перенести на завтра": ["Move to tomorrow"],
    "Перенести на сегодня": ["Move to today"],
    Счета: ["Accounts"],
    "Управлять счетами": ["Manage accounts"],
    "Операции по счёту": ["Transactions in account"],
    "Настроить категории": ["Manage categories"],
    Счёт: ["Account"],
    "Сумма и счёт": ["Amount and account"],
    "Списать со счёта": ["Pay from account"],
    "Зачислить на счёт": ["Credit to account"],
    "Валюта счёта": ["Account currency"],
    "Категория расхода": ["Expense category"],
    "Категория дохода": ["Income category"],
    "Счёт показывает, где находятся деньги. Категория — на что они потрачены или откуда поступили.":
      [
        "The account holds your money. The category describes what you spent it on or where it came from.",
      ],
    "Без счёта": ["Unassigned"],
    "На счёт": ["To account"],
    Перевод: ["Transfer"],
    "Начальный остаток": ["Opening balance"],
    "Учёт с даты": ["Track from date"],
    "Добавить счёт": ["Add account"],
    "Сохранить как шаблон": ["Save as template"],
    "Частые операции": ["Frequent transactions"],
    "Бюджет категории": ["Category budget"],
    "Лимит на месяц": ["Monthly limit"],
    "Убрать лимит": ["Remove limit"],
    "Каждый день после выполнения": ["Daily after completion"],
    "Каждую неделю после выполнения": ["Weekly after completion"],
    "Что изменить": ["Apply changes to"],
    "Эта запись": ["This occurrence"],
    "Невыполненные записи серии": ["Unfinished occurrences"],
    "Введите 0, чтобы убрать лимит.": ["Enter 0 to remove the limit."],
    Значения: ["Values"],
    "Выберите, какие записи серии нужно изменить.": [
      "Choose which occurrences to update.",
    ],
    "Черновик сохранён": ["Draft saved"],
    "Не сохранено. Текст остаётся здесь.": ["Not saved. Your text stays here."],
    "На сегодня": ["Today"],
    "На завтра": ["Tomorrow"],
    "После планирования можно записать и отметить каждый подход отдельно.": [
      "After scheduling, you can record and complete each set separately.",
    ],
    "Складываем фактические веса завершённых подходов. Если подходы не разделены, учитывается один записанный вес.":
      [
        "Adds the actual weights of completed sets. Without individual sets, one recorded weight is counted.",
      ],
    "Результаты выбранного упражнения учитываются автоматически. Процент — лучший завершённый подход последней тренировки относительно цели.":
      [
        "Exercise results are counted automatically. The percentage compares the best completed set in the latest workout with your goal.",
      ],
    "Лучший подход. Отдельные значения — в подходах ниже.": [
      "Best set. Edit individual values in the sets below.",
    ],
    "Лучший подход": ["Best set"],
    "Складываем фактические повторы завершённых подходов. Без отдельных подходов: факт × подходы. Начальное значение добавляется один раз.":
      [
        "Adds actual repetitions of completed sets. Without individual sets: actual reps × sets. The starting value is added once.",
      ],
  };
  for (const [ru, [en]] of Object.entries(labels)) {
    ctx.translations[ru] = en;
  }
  const t = (ru) =>
    ctx.translate(ru, labels[ru]?.[0] || ctx.translations[ru] || ru);
  const today = () => ctx.dateKey(new Date());
  const prefs = () => state.uiPreferences;
  const money = (value, currency = state.financeCurrency) =>
    moneyText(value, currency, ctx.displayLocale());
  const user = (node) => {
    node.dataset.userContent = "";
    return node;
  };
  function field(host, label, id, type = "text", value = "") {
    const { field: wrapper, input } = ctx.fieldControl(
      label,
      id,
      type === "select" ? "" : type,
      type === "select" ? "select" : "input",
    );
    input.value = value;
    host.append(wrapper);
    return input;
  }
  function option(select, value, label) {
    const item = make("option", "", label);
    item.value = value;
    select.append(item);
  }
  function dialog(id, title) {
    const overlay = make("div", "overlay");
    overlay.id = id;
    overlay.hidden = true;
    const form = make("form", "dialog experience-dialog");
    form.setAttribute("role", "dialog");
    form.setAttribute("aria-modal", "true");
    form.setAttribute("aria-labelledby", id + "-title");
    const head = make("div", "dialog-head"),
      heading = make("h2", "", title);
    heading.id = id + "-title";
    const close = action("×", ctx.dismissDialog, "close");
    close.setAttribute("aria-label", "Закрыть");
    head.append(heading, close);
    form.append(head);
    overlay.append(form);
    ctx.root.append(overlay);
    installBackdropClose(overlay, ctx.dismissDialog, listen);
    return form;
  }
  function saveButton(form, label = "Сохранить") {
    const row = make("div", "dialog-actions"),
      save = make("button", "button button-primary", label);
    save.type = "submit";
    row.append(action("Отмена", ctx.closeDialog), save);
    form.append(row);
  }

  // Nutrition keeps absolute consumed amounts; the source values remain editable.
  const foodForm = $("#food-form"),
    portionRow = make("div", "field-row");
  const basis = field(portionRow, "Значения", "food-basis", "select"),
    grams = field(portionRow, "Вес порции, г", "food-grams", "number");
  option(basis, "portion", "Порция");
  option(basis, "100g", "На 100 г");
  basis.value = "portion";
  for (const key of foodNumbers) $("#food-" + key).step = "0.01";
  Object.assign(grams, {
    min: "0.1",
    max: "10000",
    step: "0.1",
    inputMode: "decimal",
  });
  $("#food-calories").closest("label").before(portionRow);
  const foodDetails = make("details", "experience-details"),
    foodDetailsBody = make("div", "field-row");
  foodDetails.append(make("summary", "", "Подробнее"));
  const mealType = field(
      foodDetailsBody,
      "Приём пищи",
      "food-meal-type",
      "select",
    ),
    foodSource = field(
      foodDetailsBody,
      "Источник данных",
      "food-source",
      "select",
    );
  for (const [value, name] of [
    ["any", "Без разделения"],
    ["breakfast", "Завтрак"],
    ["lunch", "Обед"],
    ["dinner", "Ужин"],
    ["snack", "Перекус"],
  ])
    option(mealType, value, name);
  for (const [value, name] of [
    ["manual", "Моя запись"],
    ["label", "С этикетки"],
    ["estimate", "Примерная оценка"],
  ])
    option(foodSource, value, name);
  foodDetails.append(foodDetailsBody);
  foodForm.querySelector('button[type="submit"]').before(foodDetails);
  const portionPreview = make("p", "aux-note portion-preview");
  portionPreview.setAttribute("role", "status");
  portionRow.after(portionPreview);
  const recent = make("details", "experience-details food-recent");
  recent.open = true;
  recent.append(make("summary", "", "Недавнее"));
  const recentList = make("div", "experience-chips");
  recent.append(recentList);
  foodForm.prepend(recent);
  function readFoodRecord() {
    const tracking = lifeSettings(ctx.extraState).nutrition;
    const base = Object.fromEntries(
      foodNumbers.map((key) => [
        key,
        (key === "calories" ? tracking.calories : tracking.macros)
          ? Number($("#food-" + key).value) || 0
          : 0,
      ]),
    );
    const weight = grams.value === "" ? null : Number(grams.value),
      consumed = foodPortion(base, weight || 100, basis.value);
    if (
      (basis.value === "100g" && !weight) ||
      (weight !== null &&
        (!Number.isFinite(weight) || weight <= 0 || weight > 10000)) ||
      foodNumbers.some(
        (key) =>
          !Number.isFinite(consumed[key]) ||
          consumed[key] < 0 ||
          consumed[key] > (key === "calories" ? 10000 : 1000),
      )
    ) {
      portionPreview.textContent = ctx.translate(
        "Проверьте вес порции и пищевые значения.",
        "Check the portion weight and nutrition values.",
      );
      grams.focus();
      return null;
    }
    return {
      ...consumed,
      ...(weight ? { grams: weight } : {}),
      nutritionBasis: basis.value,
      nutritionBase: base,
      nutritionSource: foodSource.value,
      mealType: mealType.value,
      loggedAt: Date.now(),
    };
  }
  function previewFood() {
    grams.required = basis.value === "100g";
    if (basis.value !== "100g" || !grams.value) {
      portionPreview.textContent = "";
      return;
    }
    const result = foodPortion(
      Object.fromEntries(
        foodNumbers.map((key) => [key, $("#food-" + key).value]),
      ),
      Number(grams.value),
      basis.value,
    );
    portionPreview.textContent =
      ctx.decimal(Number(grams.value)) +
      " г · " +
      ctx.decimal(result.calories) +
      " ккал · Б " +
      ctx.decimal(result.protein) +
      " · Ж " +
      ctx.decimal(result.fat) +
      " · У " +
      ctx.decimal(result.carbs);
    user(portionPreview);
  }
  listen(foodForm, "input", previewFood);
  listen(foodForm, "change", previewFood);
  function populateFood(item) {
    ctx.resetFoodEditor();
    $("#food-name").value = item.name;
    for (const key of foodNumbers)
      $("#food-" + key).value = String(item.nutritionBase?.[key] ?? item[key]);
    basis.value = item.nutritionBasis || "portion";
    grams.value = item.grams || "";
    foodSource.value = item.nutritionSource || "manual";
    mealType.value = item.mealType || "any";
    previewFood();
    $("#food-calories").focus();
  }
  const yesterdayForm = dialog("food-repeat-dialog", "Повторить вчера"),
    yesterdayList = make("div", "experience-choice-list");
  yesterdayForm.append(yesterdayList);
  saveButton(yesterdayForm, "Добавить выбранное");
  let yesterdayItems = [];
  const repeatFood = action(
    "Повторить вчера",
    () => {
      yesterdayList.replaceChildren();
      yesterdayItems = ctx.foodLogs.filter(
        (item) =>
          ctx.lifeDay(item, "foodLogs") ===
          ctx.shiftDate($("#food-day").value || ctx.personalDay(), -1),
      );
      for (const item of yesterdayItems) {
        const row = make("label", "experience-choice"),
          check = make("input");
        check.type = "checkbox";
        check.value = String(item.id);
        // Usually the whole yesterday repeats: start with everything ticked.
        check.checked = true;
        row.append(
          check,
          user(
            make(
              "span",
              "",
              item.name + " · " + ctx.shownCalories(item.calories),
            ),
          ),
        );
        yesterdayList.append(row);
      }
      if (!yesterdayItems.length)
        yesterdayList.append(
          make("p", "aux-note", "Записей за этот день пока нет."),
        );
      ctx.openDialog("food-repeat-dialog", repeatFood);
    },
    "text-button",
  );
  $("#saved-meals-open").before(repeatFood);
  listen(yesterdayForm, "submit", (event) => {
    event.preventDefault();
    const selected = new Set(
      [...yesterdayList.querySelectorAll("input:checked")].map((input) =>
        Number(input.value),
      ),
    );
    const added = yesterdayItems
      .filter((item) => selected.has(item.id))
      .map((item) => ({
        ...structuredClone(item),
        id: ctx.createId(),
        date: $("#food-day").value || ctx.personalDay(),
        loggedAt: Date.now(),
      }));
    for (const item of added) {
      delete item._syncId;
      delete item.source;
      delete item.occurredAt;
      stampLifeRecord(item, ctx.extraState, "foodLogs");
    }
    if (!added.length) return;
    ctx.foodLogs.push(...added);
    ctx.closeDialog();
    ctx.renderFood();
    ctx.renderLife();
    ctx.persistState();
    ctx.notify(ctx.translate("Еда добавлена", "Food added"), () => {
      const ids = new Set(added.map((item) => item.id));
      for (let index = ctx.foodLogs.length - 1; index >= 0; index--)
        if (ids.has(ctx.foodLogs[index].id)) ctx.foodLogs.splice(index, 1);
      ctx.renderFood();
      ctx.renderLife();
    });
  });
  function renderFood() {
    recentList.replaceChildren();
    const seen = new Set();
    for (const item of [...ctx.foodLogs].sort(
      (a, b) => b.date.localeCompare(a.date) || b.id - a.id,
    )) {
      if (seen.has(item.name)) continue;
      seen.add(item.name);
      recentList.append(
        user(action(item.name, () => populateFood(item), "experience-chip")),
      );
      if (seen.size >= 6) break;
    }
    recent.hidden = !seen.size;
    for (const [index, node] of [...$("#food-log").children].entries()) {
      const item = ctx.foodLogs.filter(
        (row) => ctx.lifeDay(row, "foodLogs") === $("#food-day").value,
      )[index];
      if (!item) continue;
      // A hand-written entry needs no label: that is what every entry is.
      const origin = {
          label: "С этикетки",
          estimate: "Примерная оценка",
        }[item.nutritionSource],
        details = [
          item.grams && ctx.decimal(item.grams) + " г",
          origin && t(origin),
        ]
          .filter(Boolean)
          .join(" · ");
      if (details)
        node
          .querySelector(".food-log-body")
          ?.append(make("small", "aux-note food-source-label", details));
    }
  }

  // Context is optional and saved with the actual check-in, not as a separate diary.
  const tagsDetails = make("details", "experience-details checkin-context"),
    tagsHost = make("div", "experience-chips");
  tagsDetails.append(
    make("summary", "", "Что происходило · по желанию"),
    tagsHost,
  );
  let selectedTags = new Set();
  for (const name of ["Работа", "Общение", "Боль", "Отдых"]) {
    const chip = action(
      name,
      () => {
        selectedTags.has(name)
          ? selectedTags.delete(name)
          : selectedTags.add(name);
        chip.setAttribute("aria-pressed", String(selectedTags.has(name)));
      },
      "experience-chip",
    );
    chip.dataset.contextTag = name;
    chip.setAttribute("aria-pressed", "false");
    tagsHost.append(chip);
  }
  const customTags = field(
    tagsDetails,
    "Свои метки через запятую",
    "checkin-tags",
  );
  customTags.maxLength = 350;
  $("#state-form .dialog-actions").before(tagsDetails);
  function openCheckin(item) {
    selectedTags = new Set(
      (item?.tags || []).filter((tag) =>
        ["Работа", "Общение", "Боль", "Отдых"].includes(tag),
      ),
    );
    customTags.value = (item?.tags || [])
      .filter((tag) => !selectedTags.has(tag))
      .join(", ");
    tagsDetails.open = Boolean(item?.tags?.length);
    for (const chip of tagsHost.children)
      chip.setAttribute(
        "aria-pressed",
        String(selectedTags.has(chip.dataset.contextTag)),
      );
  }
  function checkinTags() {
    return [
      ...new Set([
        ...selectedTags,
        ...customTags.value
          .split(",")
          .map((tag) => tag.trim())
          .filter(Boolean),
      ]),
    ]
      .slice(0, 12)
      .map((tag) => tag.slice(0, 40));
  }
  const scopes = {};
  for (const kind of ["task", "event"]) {
    const scope = field(
      $("#" + kind + "-form"),
      "Что изменить",
      kind + "-series-scope",
      "select",
    );
    option(scope, "one", "Эта запись");
    option(scope, "pending", "Невыполненные записи серии");
    $("#" + kind + "-error").before(scope.closest("label"));
    scopes[kind] = scope;
  }
  function openSeries(kind, item) {
    scopes[kind].value = "one";
    scopes[kind].closest("label").hidden = !item?.repeat;
  }
  function seriesTargets(kind, item) {
    if (
      !item?.repeat ||
      scopes[kind].value !== "pending" ||
      (!item.repeatKey && item.seriesId == null)
    )
      return [item];
    return (kind === "task" ? ctx.tasks : ctx.events).filter(
      (row) =>
        row === item ||
        (!row.done &&
          (item.repeatKey
            ? row.repeatKey === item.repeatKey
            : row.seriesId === item.seriesId)),
    );
  }
  function renderDay(day) {
    const host = $("#life-day-detail");
    host.querySelector(".experience-day")?.remove();
    const data = ctx.snapshotData(),
      history = make("details", "experience-details experience-day");
    history.open = true;
    history.classList.toggle("is-twelve-hour", currentRegion().twelveHour);
    history.append(make("summary", "", "История дня"));
    const rows = [];
    const add = (time, name, note, run, label = false, checkinAt = null) =>
      rows.push({ time, name, note, run, label, checkinAt });
    const clock = (at) =>
      ctx.dateKey(new Date(at)) === day ? localTime(new Date(at)) : "—";
    for (const sleep of data.sleepLogs.filter(
      (item) => ctx.lifeDay(item, "sleepLogs") === day,
    ))
      add(
        "—",
        "Сон",
        ctx.decimal(sleep.hours) +
          " " +
          ctx.translate("ч", "h") +
          (sleep.note ? " · " + sleep.note : ""),
        () => ctx.openSleepLog(sleep),
        true,
      );
    for (const item of data.foodLogs.filter(
      (item) => ctx.lifeDay(item, "foodLogs") === day,
    ))
      add(
        clock(item.occurredAt || item.loggedAt),
        item.name,
        lifeSettings(data).nutrition.calories
          ? ctx.shownCalories(item.calories)
          : "Питание",
        () => ctx.editEntity("food", item),
      );
    for (const item of data.checkins.filter(
      (row) => ctx.lifeDay(row, "checkins") === day,
    ))
      add(
        clock(item.at),
        "Самочувствие",
        [
          t("Настроение") + " " + item.mood + "/5",
          t("Энергия") + " " + item.energy + "/5",
          t("Стресс") + " " + item.stress + "/5",
          ...(item.tags || []).map((tag) =>
            ["Работа", "Общение", "Боль", "Отдых"].includes(tag) ? t(tag) : tag,
          ),
          item.note,
        ]
          .filter(Boolean)
          .join(" · "),
        () => ctx.showStateDialog(null, item),
        true,
        item.at,
      );
    for (const item of data.workouts.filter(
      (row) => ctx.lifeDay(row, "workouts") === day,
    ))
      add(
        item.time,
        item.name,
        item.duration +
          " " +
          ctx.translate("мин", "min") +
          " · " +
          (item.done
            ? ctx.translate("Выполнено", "Completed")
            : ctx.translate("Запланировано", "Planned")),
        () => ctx.openWorkoutResults(item),
      );
    for (const item of data.events.filter(
      (row) => row.date === day && !row.workoutId,
    ))
      add(
        item.start,
        item.title,
        ctx.translate("до ", "until ") +
          clockText(item.end) +
          (item.done ? " · " + ctx.translate("Выполнено", "Completed") : ""),
        () => ctx.openEvent(item),
      );
    for (const item of rows.sort((a, b) =>
      a.time === "—"
        ? b.time === "—"
          ? 0
          : -1
        : b.time === "—"
          ? 1
          : a.time.localeCompare(b.time),
    )) {
      const row = item.run
        ? action("", item.run, "experience-day-row")
        : make("div", "experience-day-row");
      if (item.checkinAt !== null) {
        row.dataset.checkinAt = String(item.checkinAt);
        row.classList.add("life-checkin-entry");
      }
      row.append(
        make("time", "", clockText(item.time)),
        user(make("strong", "", item.label ? t(item.name) : item.name)),
        user(make("small", "aux-note", item.note)),
      );
      history.append(row);
    }
    if (!rows.length)
      history.append(make("p", "aux-note", "Записей за этот день пока нет."));
    host.append(history);
  }

  // Project views reuse the same draggable cards and records.
  installProjectWorkflow(ctx, dialog);
  const projectTitleRow = make("div", "project-title-row");
  const projectName = $("#project-name");
  projectName.before(projectTitleRow);
  projectTitleRow.append(projectName, $(".project-list-panel"));
  const projectTools = make("div", "experience-project-tools"),
    projectSearch = make("input");
  const searchField = make("div", "project-search-field"),
    searchIcon = make("i");
  searchIcon.dataset.lucide = "search";
  searchIcon.setAttribute("aria-hidden", "true");
  searchField.setAttribute("role", "search");
  projectSearch.type = "search";
  projectSearch.id = "project-task-search";
  projectSearch.placeholder = t("Найти задачу");
  projectSearch.setAttribute("aria-label", "Найти в проекте");
  const clearSearch = action(
    "",
    () => {
      projectSearch.value = "";
      searchProject();
      projectSearch.focus();
    },
    "project-search-clear",
  );
  clearSearch.setAttribute("aria-label", t("Очистить поиск"));
  const clearIcon = make("i");
  clearIcon.dataset.lucide = "x";
  clearIcon.setAttribute("aria-hidden", "true");
  clearSearch.append(clearIcon);
  clearSearch.hidden = true;
  searchField.append(searchIcon, projectSearch, clearSearch);
  const viewButtons = make("div", "experience-chips");
  for (const [view, label] of [
    ["board", "Доска"],
    ["list", "Таблица"],
  ]) {
    const button = action(
      label,
      () => {
        state.projectView = view;
        ctx.renderProjects();
        ctx.persistState();
      },
      "experience-chip",
    );
    button.dataset.projectView = view;
    viewButtons.append(button);
  }
  projectTools.append(searchField, viewButtons);
  const searchEmpty = make("p", "aux-note", "Ничего не найдено");
  searchEmpty.id = "project-search-empty";
  searchEmpty.setAttribute("role", "status");
  searchEmpty.hidden = true;
  // The panel is a wrapping row: this line takes the whole width.
  searchEmpty.style.flex = "0 0 100%";
  $("#project-task-list").before(projectTools, searchEmpty);
  const nextTask = make("div", "project-next-task"),
    relatedThoughts = make("div", "project-related-thoughts");
  const summary = make("div", "project-compact-summary");
  summary.append($(".project-progress"), nextTask, relatedThoughts);
  $("#project-hero").append(summary);
  let searching = false;
  // Finished tasks are drawn in full only during a search, so the board is
  // drawn again when it begins and ends; in between the cards just hide.
  function searchProject() {
    if (Boolean(projectSearch.value.trim()) === searching) renderProject();
    else ctx.renderProjects();
  }
  listen(projectSearch, "input", searchProject);
  listen(projectSearch, "keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      projectSearch.blur();
    } else if (event.key === "Escape" && projectSearch.value) {
      event.preventDefault();
      event.stopPropagation();
      projectSearch.value = "";
      searchProject();
    }
  });
  let lastProject = null;
  function renderProject(
    project = ctx.projects.find((item) => item.id === ctx.selectedProjectId()),
  ) {
    if (lastProject !== project?.id) {
      projectSearch.value = "";
      lastProject = project?.id;
    }
    const host = $("#project-task-list");
    host.dataset.view = state.projectView === "list" ? "list" : "board";
    for (const button of viewButtons.children)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.projectView === host.dataset.view),
      );
    const query = searchable(projectSearch.value.trim());
    searching = Boolean(query);
    clearSearch.hidden = !projectSearch.value;
    let found = false;
    for (const card of host.querySelectorAll(".project-board-card")) {
      const kind = card.dataset.kind,
        id = Number(card.dataset.itemId),
        item = (kind === "event" ? ctx.events : ctx.tasks).find(
          (item) => item.id === id,
        );
      card.hidden = Boolean(
        query &&
        !searchable(
          item ? item.title + " " + (item.description || "") : card.textContent,
        ).includes(query),
      );
      found ||= !card.hidden;
    }
    searchEmpty.hidden = !query || found;
    nextTask.replaceChildren();
    relatedThoughts.replaceChildren();
    if (!project) return;
    const items = [
      ...ctx.tasks.map((item) => ({ item, kind: "task" })),
      ...ctx.events.map((item) => ({ item, kind: "event" })),
    ]
      .filter(({ item }) => item.context === project.name && !item.done)
      .sort(
        (a, b) =>
          Number(b.item.status === "active") -
            Number(a.item.status === "active") ||
          (a.item.date || "9999").localeCompare(b.item.date || "9999") ||
          (a.item.order || 0) - (b.item.order || 0),
      );
    if (items[0]) {
      const { item, kind } = items[0];
      nextTask.append(
        make("small", "aux-note", "Следующая задача"),
        user(
          action(
            item.title,
            () => ctx.editEntity(kind, item),
            "project-next-title",
          ),
        ),
      );
    }
    const nextTitle = nextTask.querySelector(".project-next-title");
    if (nextTitle)
      nextTitle.replaceChildren(
        make("span", "project-next-text", nextTitle.textContent),
      );
    const linked = state.thoughts.filter((thought) =>
      thought.links?.some(
        (link) => link.kind === "project" && link.id === project.id,
      ),
    );
    if (linked.length) {
      relatedThoughts.append(make("small", "aux-note", "Связанные мысли"));
      for (const item of linked.slice(0, 4))
        relatedThoughts.append(
          user(
            action(
              item.title,
              () => ctx.openThought(item, false),
              "text-button",
            ),
          ),
        );
    }
  }

  // Accounts, reusable transactions and optional category budgets.
  const accountForm = dialog("finance-accounts-dialog", "Счета"),
    accountList = make("div", "experience-choice-list finance-account-list"),
    accountFormTitle = make("h3", "finance-account-form-title", "Новый счёт");
  accountForm.append(accountList, accountFormTitle);
  const accountName = field(accountForm, "Название", "account-name"),
    accountCurrency = field(accountForm, "Валюта", "account-currency", "text"),
    accountFrom = field(
      accountForm,
      "Учёт с даты",
      "account-from",
      "date",
      today(),
    );
  const accountOpening = field(
    accountForm,
    "Сколько денег было в этот день",
    "account-opening",
  );
  accountOpening.inputMode = "decimal";
  accountOpening.autocomplete = "off";
  accountOpening.placeholder = "0";
  accountOpening.maxLength = 30;
  accountName.required = true;
  accountName.maxLength = 80;
  accountFrom.required = true;
  Object.assign(accountCurrency, {
    pattern: "[A-Z]{3}",
    maxLength: 3,
    required: true,
    placeholder: "KZT",
  });
  listen(accountCurrency, "input", () => {
    accountCurrency.value = accountCurrency.value
      .toUpperCase()
      .replace(/[^A-Z]/g, "");
  });
  accountCurrency.setAttribute("list", "account-currencies");
  const currencySuggestions = make("datalist");
  currencySuggestions.id = "account-currencies";
  for (const code of currencyCodes) option(currencySuggestions, code, code);
  accountForm.append(
    currencySuggestions,
    make(
      "p",
      "aux-note",
      "Записываете траты задним числом? Поставьте дату первой из них и остаток на то утро: он есть в выписке банка. Остаток не считается доходом.",
    ),
  );
  saveButton(accountForm, "Добавить счёт");
  let editingAccount = null,
    accountForPayment = false;
  const accountSubmit = accountForm.querySelector('button[type="submit"]');
  function openAccounts(opener, forPayment = false) {
    accountForPayment = forPayment;
    renderAccountManager();
    fillAccount();
    ctx.openDialog("finance-accounts-dialog", opener || accountButton);
  }
  // Leaving the account window returns to the transaction it was opened from,
  // with the sum that was already typed there.
  const accountOverlay = $("#finance-accounts-dialog");
  new MutationObserver(() => {
    if (!accountOverlay.hidden || !accountForPayment || ctx.hasDialog()) return;
    accountForPayment = false;
    ctx.openDialog("finance-dialog", $("#finance-add"));
  }).observe(accountOverlay, { attributeFilter: ["hidden"] });
  function fillAccount(item = null) {
    editingAccount = item?.key || null;
    accountName.value = item?.name || "";
    accountFrom.value = item?.from || today();
    const opening = item ? openingAmount(state.financeLogs, item) : 0;
    accountOpening.value = opening
      ? plainAmount(opening, ctx.effectiveLanguage() === "en")
      : "";
    accountCurrency.value = item?.currency || state.financeCurrency;
    accountCurrency.disabled = Boolean(
      item &&
      state.financeLogs.some(
        (row) => row.accountKey === item.key || row.toAccountKey === item.key,
      ),
    );
    accountSubmit.textContent = item ? t("Сохранить") : t("Добавить счёт");
    accountFormTitle.textContent = item ? "Изменить счёт" : "Новый счёт";
  }
  const accountButton = action(
    "Управлять счетами",
    () => openAccounts(accountButton),
    "text-button",
  );
  const accountTools = make("div", "finance-account-tools");
  const addAccount = action(
    "+ Добавить счёт",
    (event) => openAccounts(event.currentTarget),
    "button",
  );
  addAccount.id = "finance-account-add";
  accountTools.append(accountButton, addAccount);
  $("#finance-totals").before(accountTools);
  const accountStrip = make("div", "finance-account-strip");
  $("#finance-totals").after(accountStrip);
  const accountTotals = make("div", "finance-all-balances"),
    accountFilter = make("select");
  accountFilter.setAttribute("aria-label", "Операции по счёту");
  $("#finance-totals").before(accountTotals);
  const accountFilterLabel = make(
    "label",
    "finance-account-filter",
    "Операции по счёту",
  );
  accountFilterLabel.append(accountFilter);
  accountTools.append(accountFilterLabel);
  let selectedAccount = "";
  listen(accountFilter, "change", () => selectAccount(accountFilter.value));
  function selectAccount(key) {
    selectedAccount = key;
    const account = accounts().find((item) => item.key === key);
    if (account) state.financeCurrency = account.currency;
    prefs().lastFinanceAccount = key;
    ctx.renderFinances();
  }
  const financeForm = $("#finance-dialog-form"),
    financeAccount = field(financeForm, "Счёт", "finance-account", "select"),
    financeTo = field(financeForm, "На счёт", "finance-to-account", "select");
  $(".finance-category-field").before(
    financeAccount.closest("label"),
    financeTo.closest("label"),
  );
  const moneyGroup = make("fieldset", "finance-money-group");
  moneyGroup.append(make("legend", "", "Сумма и счёт"));
  const amountField = $("#finance-amount").closest("label");
  amountField.before(moneyGroup);
  moneyGroup.append(
    financeAccount.closest("label"),
    financeTo.closest("label"),
    $("#finance-entry-currency").closest("label"),
    amountField,
  );
  $("#finance-entry-currency").closest("label").firstChild.textContent =
    "Валюта счёта";
  const financeHelp = make(
    "p",
    "finance-form-help",
    "Счёт показывает, где находятся деньги. Категория — на что они потрачены или откуда поступили.",
  );
  $(".finance-category-field").before(financeHelp);
  option($("#finance-type"), "transfer", "Перевод");
  const templateWrap = make("label", "experience-choice"),
    templateCheck = make("input");
  templateCheck.type = "checkbox";
  templateWrap.append(templateCheck, make("span", "", "Сохранить как шаблон"));
  $("#finance-note").closest("label").after(templateWrap);
  const templateDetails = make("details", "experience-details"),
    templateList = make("div", "experience-chips");
  templateDetails.append(make("summary", "", "Частые операции"), templateList);
  $("#finance-add").closest(".section-toolbar").after(templateDetails);
  const financeError = make("p", "experience-error");
  financeError.id = "finance-form-error";
  financeError.setAttribute("role", "alert");
  financeError.setAttribute("aria-live", "polite");
  financeError.hidden = true;
  amountField.after(financeError);
  $("#finance-amount").setAttribute("aria-describedby", financeError.id);
  function showFinanceError(message, reveal = true) {
    financeError.textContent = message;
    financeError.hidden = !message;
    $("#finance-amount").setAttribute("aria-invalid", String(Boolean(message)));
    if (message && reveal)
      window.requestAnimationFrame(() => revealInDialog(financeError));
  }
  listen($("#finance-amount"), "input", () => showFinanceError(""));
  if (window.visualViewport)
    listen(window.visualViewport, "resize", () => {
      if (!financeError.hidden)
        window.requestAnimationFrame(() => revealInDialog(financeError));
    });
  const accounts = () => prefs().financeAccounts || [];
  function renderAccountManager() {
    accountList.replaceChildren();
    for (const account of accounts()) {
      const row = make("div", "experience-choice finance-account-manager-row");
      row.append(
        user(
          make(
            "span",
            "finance-account-name",
            account.name + " · " + account.currency,
          ),
        ),
        action(
          "Изменить",
          () => {
            fillAccount(account);
            accountName.focus();
          },
          "text-button",
        ),
      );
      const remove = action(
        "Удалить",
        () => {
          if (
            state.financeLogs.some(
              (item) =>
                item.accountKey === account.key ||
                item.toAccountKey === account.key,
            )
          ) {
            ctx.notify(
              ctx.translate(
                "На счёте есть операции. Сначала перенесите их на другой счёт.",
                "This account has transactions. Move them to another account first.",
              ),
            );
            return;
          }
          const index = accounts().indexOf(account);
          prefs().financeAccounts = accounts().filter(
            (item) => item.key !== account.key,
          );
          if (editingAccount === account.key) fillAccount();
          renderAccountManager();
          renderFinance();
          ctx.persistState();
          ctx.notify(ctx.translate("Счёт удалён", "Account removed"), () => {
            const restored = [...accounts()];
            restored.splice(index, 0, account);
            prefs().financeAccounts = restored;
            renderAccountManager();
            renderFinance();
          });
        },
        "text-button",
      );
      row.append(remove);
      accountList.append(row);
    }
  }
  /** Entries keep their identity: open windows and undo buttons hold them. */
  function takeRows(rows) {
    const kept = new Map(state.financeLogs.map((row) => [row.id, row]));
    state.financeLogs.splice(
      0,
      state.financeLogs.length,
      ...rows.map((row) => {
        const old = kept.get(row.id);
        return old ? Object.assign(old, row) : row;
      }),
    );
  }
  listen(accountForm, "submit", (event) => {
    event.preventDefault();
    if (!accountForm.reportValidity() || !accountName.value.trim()) return;
    if (!editingAccount && accounts().length >= 100) {
      ctx.notify(
        ctx.translate(
          "Можно добавить до 100 счетов.",
          "You can add up to 100 accounts.",
        ),
      );
      return;
    }
    if (
      accounts().some(
        (item) =>
          item.key !== editingAccount &&
          item.currency === accountCurrency.value &&
          item.name.toLocaleLowerCase() ===
            accountName.value.trim().toLocaleLowerCase(),
      )
    ) {
      ctx.notify(
        ctx.translate(
          "Счёт с таким названием уже есть.",
          "An account with this name already exists.",
        ),
      );
      return;
    }
    const record = {
      key: editingAccount || crypto.randomUUID(),
      name: accountName.value.trim(),
      currency: accountCurrency.value,
      opening: 0,
      from: accountFrom.value,
    };
    const opening = accountOpening.value.trim()
      ? parseAmount(accountOpening.value, ctx.effectiveLanguage() === "en")
      : 0;
    if (opening === null || opening < 0 || opening > 1e12) {
      ctx.notify(
        ctx.translate(
          "Проверьте остаток: нужно число от нуля.",
          "Check the opening balance: it has to be zero or more.",
        ),
      );
      accountOpening.focus();
      return;
    }
    const next = editingAccount
      ? accounts().map((item) => (item.key === editingAccount ? record : item))
      : [...accounts(), record];
    const rows = structuredClone(state.financeLogs);
    setOpening(rows, record, opening, ctx.createId);
    const error = ledgerError(next, rows);
    if (error) {
      ctx.notify(error);
      return;
    }
    prefs().financeAccounts = next;
    takeRows(rows);
    ctx.renderFinances();
    ctx.persistState();
    ctx.closeDialog();
    if (!accountForPayment) return;
    // The first account was created from an unfinished transaction: go back
    // to it with the new account already chosen.
    accountForPayment = false;
    ctx.openDialog("finance-dialog", $("#finance-add"));
    refreshAccountOptions();
    financeAccount.value = record.key;
    showFinanceError("");
    refreshAccountOptions();
  });
  function refreshAccountOptions() {
    const source = accounts().find(
      (account) => account.key === financeAccount.value,
    );
    const entryCurrency = $("#finance-entry-currency");
    if (source) entryCurrency.value = source.currency;
    entryCurrency.disabled = Boolean(source);
    for (const select of [financeAccount, financeTo]) {
      const before = select.value;
      select.replaceChildren();
      option(select, "", "Выберите счёт");
      for (const account of accounts().filter(
        (item) =>
          select === financeAccount ||
          (item.currency === entryCurrency.value &&
            item.key !== financeAccount.value),
      ))
        option(select, account.key, account.name + " · " + account.currency);
      select.value = [...select.options].some((item) => item.value === before)
        ? before
        : "";
    }
    financeTo.closest("label").hidden = $("#finance-type").value !== "transfer";
    $(".finance-category-field").hidden =
      $("#finance-type").value === "transfer";
    financeHelp.hidden = $("#finance-type").value === "transfer";
    financeAccount.closest("label").firstChild.textContent = t(
      $("#finance-type").value === "income"
        ? "Зачислить на счёт"
        : "Списать со счёта",
    );
    $(".finance-category-field > span").textContent = t(
      $("#finance-type").value === "income"
        ? "Категория дохода"
        : "Категория расхода",
    );
    financeJournal?.renderPayment();
  }
  listen(financeAccount, "change", () => {
    showFinanceError("");
    refreshAccountOptions();
  });
  listen($("#finance-entry-currency"), "change", refreshAccountOptions);
  listen($("#finance-currency"), "change", () => {
    if (
      accounts().find((item) => item.key === selectedAccount)?.currency !==
      state.financeCurrency
    )
      selectedAccount = "";
    ctx.renderFinances();
  });
  listen($("#finance-type"), "change", refreshAccountOptions);
  function openFinance(item, copy = false) {
    showFinanceError("");
    templateCheck.checked = false;
    financeAccount.value = "";
    refreshAccountOptions();
    // An account in another currency would turn 20 $ into 20 ₸ without a word.
    const currency = item?.currency || state.financeCurrency,
      same = accounts().filter((row) => row.currency === currency),
      usual =
        same.find((row) => row.key === prefs().lastFinanceAccount) ||
        (same.length === 1 && !item?.legacyFinance ? same[0] : null);
    financeAccount.value =
      item?.accountKey || selectedAccount || usual?.key || "";
    // With a single account there is nothing to choose from.
    if (
      !financeAccount.value &&
      !item?.legacyFinance &&
      accounts().length === 1
    )
      financeAccount.value = accounts()[0].key;
    financeTo.value = item?.toAccountKey || "";
    if (!item) {
      const recent = [...state.financeLogs]
        .filter((row) => row.type === $("#finance-type").value)
        .sort((a, b) => b.id - a.id)[0];
      if (recent) $("#finance-category").value = recent.category;
    }
    refreshAccountOptions();
    if (item?.legacyFinance)
      showFinanceError(
        "Старая запись сохранена в истории. Выберите счёт, чтобы включить её в учёт.",
        false,
      );
    financeJournal?.opened(copy ? null : item);
  }
  // The first day of an account moved by the latest entry, for its undo.
  let lastShift = null;
  const shiftText = (moved) =>
    moved
      .map((account) =>
        ctx.translate(
          "Учёт счёта «" +
            account.name +
            "» теперь с " +
            ctx.datedLabel(account.from) +
            ", остаток на начало: " +
            money(account.opening, account.currency),
          "“" +
            account.name +
            "” is now tracked from " +
            ctx.datedLabel(account.from) +
            ", opening balance: " +
            money(account.opening, account.currency),
        ),
      )
      .join(". ");
  function readFinanceRecord(record, editing = null) {
    if (
      record.type === "transfer" &&
      (!financeAccount.value ||
        !financeTo.value ||
        financeAccount.value === financeTo.value)
    ) {
      showFinanceError(
        ctx.translate(
          "Выберите два разных счёта одной валюты.",
          "Choose two different accounts in the same currency.",
        ),
      );
      return null;
    }
    if (record.type !== "transfer" && !financeAccount.value) {
      showFinanceError(
        !accounts().length
          ? ctx.translate(
              "Сначала добавьте счёт: деньги списываются со счёта или приходят на него.",
              "Add an account first: money leaves an account or arrives in one.",
            )
          : record.type === "income"
            ? ctx.translate(
                "Выберите счёт, на который придут деньги: нажмите на его карточку.",
                "Choose the account the money goes to: tap its card.",
              )
            : ctx.translate(
                "Выберите счёт, с которого списать деньги: нажмите на его карточку.",
                "Choose the account to pay from: tap its card.",
              ),
      );
      return null;
    }
    const result = {
      ...record,
      accountKey: financeAccount.value,
      toAccountKey: record.type === "transfer" ? financeTo.value : "",
      category: record.type === "transfer" ? "Перевод" : record.category,
      legacyFinance: false,
      postedAt:
        editing && !editing.legacyFinance
          ? editing.postedAt || editing.id
          : Date.now(),
    };
    const candidate = {
      ...editing,
      ...result,
      id: editing?.id || ctx.createId(),
    };
    const rows = structuredClone(
      state.financeLogs.filter((item) => item !== editing),
    );
    rows.push(candidate);
    const movedAccounts = structuredClone(accounts()),
      moved = backdateAccounts(movedAccounts, rows, ctx.createId);
    const error = ledgerError(movedAccounts, rows);
    if (error) {
      showFinanceError(error);
      return null;
    }
    lastShift = null;
    prefs().lastFinanceAccount = financeAccount.value;
    // The saved entry has to be seen: stop showing another account only.
    if (![result.accountKey, result.toAccountKey].includes(selectedAccount))
      selectedAccount = "";
    if (templateCheck.checked) {
      const { date, postedAt, ...template } = result;
      const templates = prefs().financeTemplates || [];
      if (
        templates.length >= 30 &&
        !templates.some(
          (item) => JSON.stringify(item) === JSON.stringify(template),
        )
      ) {
        showFinanceError(
          ctx.translate(
            "Уже есть 30 шаблонов. Удалите лишний или снимите отметку сохранения шаблона.",
            "There are already 30 templates. Remove one or uncheck Save as template.",
          ),
        );
        return null;
      }
      if (
        templates.length < 30 &&
        !templates.some(
          (item) => JSON.stringify(item) === JSON.stringify(template),
        )
      )
        prefs().financeTemplates = [...templates, template];
    }
    if (moved.length) {
      lastShift = {
        postedAt: result.postedAt,
        text: shiftText(moved),
        accounts: accounts(),
        after: JSON.stringify(movedAccounts),
        openings: moved.map((account) => [
          account.key,
          openingAmount(state.financeLogs, account),
        ]),
      };
      prefs().financeAccounts = movedAccounts;
      const others = rows.filter((row) => row !== candidate);
      takeRows(editing ? [...others, editing] : others);
    }
    return result;
  }
  const budgetForm = dialog("finance-budget-dialog", "Бюджет категории"),
    budgetCategory = field(
      budgetForm,
      "Категория",
      "budget-category",
      "select",
    ),
    budgetLimit = field(budgetForm, "Лимит на месяц", "budget-limit", "number");
  Object.assign(budgetLimit, {
    min: "0",
    max: "1000000000000",
    step: "0.01",
    required: true,
    inputMode: "decimal",
  });
  budgetLimit.dataset.money = "";
  saveButton(budgetForm);
  budgetLimit
    .closest("label")
    .after(make("small", "aux-note", "Введите 0, чтобы убрать лимит."));
  const budgetButton = action(
    "Бюджет категории",
    () => {
      budgetCategory.replaceChildren();
      for (const name of [
        ...new Set([
          ...ctx.financeCategoryNames(),
          ...state.financeLogs
            .filter((item) => item.type === "expense")
            .map((item) => item.category),
        ]),
      ])
        option(budgetCategory, name, name);
      updateBudgetInput();
      ctx.openDialog("finance-budget-dialog", budgetButton);
    },
    "text-button",
  );
  $("#finance-categories").before(budgetButton);
  function updateBudgetInput() {
    budgetLimit.value =
      (prefs().financeBudgets || []).find(
        (item) =>
          item.category === budgetCategory.value &&
          item.currency === state.financeCurrency,
      )?.limit ?? "";
  }
  listen(budgetCategory, "change", updateBudgetInput);
  listen(budgetForm, "submit", (event) => {
    event.preventDefault();
    if (!budgetForm.reportValidity() || !budgetCategory.value) return;
    const limit = Number(budgetLimit.value);
    prefs().financeBudgets = (prefs().financeBudgets || []).filter(
      (item) =>
        item.category !== budgetCategory.value ||
        item.currency !== state.financeCurrency,
    );
    if (limit > 0)
      prefs().financeBudgets.push({
        category: budgetCategory.value,
        currency: state.financeCurrency,
        limit,
      });
    ctx.closeDialog();
    ctx.renderFinances();
    ctx.persistState();
  });
  function renderFinance() {
    if (
      selectedAccount &&
      !accounts().some((item) => item.key === selectedAccount)
    )
      selectedAccount = "";
    refreshAccountOptions();
    accountStrip.replaceChildren();
    const month = $("#finance-month").value,
      through = today();
    const monthlyBudget = $("#finance-period-mode").value === "month";
    const balances = accountBalances(
      accounts(),
      state.financeLogs,
      null,
      through,
    );
    accountTotals.replaceChildren(
      make("small", "aux-note", "Общий остаток по валютам"),
    );
    const byCurrency = new Map();
    for (const account of balances)
      byCurrency.set(
        account.currency,
        (byCurrency.get(account.currency) || 0) +
          Math.round(account.balance * 100),
      );
    for (const [code, cents] of byCurrency)
      accountTotals.append(user(make("strong", "", money(cents / 100, code))));
    if (!balances.length)
      accountTotals.append(
        make("span", "aux-note", "Добавьте счёт, чтобы начать учёт"),
      );
    accountFilter.replaceChildren();
    option(accountFilter, "", "Все счета");
    for (const account of accounts())
      option(
        accountFilter,
        account.key,
        account.name + " · " + account.currency,
      );
    accountFilter.value = selectedAccount;
    for (const id of ["finance-currency", "finance-entry-currency"]) {
      const select = $("#" + id);
      for (const account of accounts())
        if (
          ![...select.options].some((item) => item.value === account.currency)
        )
          option(select, account.currency, account.currency);
    }
    $("#finance-currency").value = state.financeCurrency;
    const balanceTotal =
      balances
        .filter(
          (account) =>
            account.currency === state.financeCurrency &&
            (!selectedAccount || account.key === selectedAccount),
        )
        .reduce((sum, account) => sum + Math.round(account.balance * 100), 0) /
      100;
    const total = $("#finance-totals .finance-total");
    if (total) {
      total.querySelector("small").textContent = "Доступно сейчас";
      total.querySelector("strong").textContent = balances.some(
        (account) => account.currency === state.financeCurrency,
      )
        ? money(balanceTotal)
        : "—";
    }
    if (balances.length)
      accountStrip.append(
        user(
          make(
            "small",
            "aux-note finance-account-date",
            ctx.translate("Остатки на ", "Balances as of ") +
              ctx.shortDate(through),
          ),
        ),
      );
    for (const account of balances) {
      const card = action(
        "",
        () => selectAccount(account.key),
        "finance-account-card",
      );
      card.setAttribute(
        "aria-pressed",
        String(selectedAccount === account.key),
      );
      card.append(
        user(make("small", "", account.name)),
        user(make("strong", "", money(account.balance, account.currency))),
      );
      accountStrip.append(card);
    }
    const legacy = state.financeLogs.filter(
      (item) => item.legacyFinance,
    ).length;
    if (legacy)
      accountStrip.append(
        make(
          "small",
          "aux-note finance-account-date",
          "Старые записи вне остатков: " +
            legacy +
            ". Их можно открыть и привязать к счёту, если хватает средств.",
        ),
      );
    templateList.replaceChildren();
    templateDetails.hidden = !(prefs().financeTemplates || []).length;
    for (const template of prefs().financeTemplates || []) {
      const wrap = make("div", "finance-template-chip");
      const button = user(
        action(
          template.category + " · " + money(template.amount, template.currency),
          () => {
            ctx.openFinance({ ...template, date: today() }, null, true);
            templateCheck.checked = false;
          },
          "experience-chip",
        ),
      );
      const remove = action(
        "×",
        () => {
          const before = structuredClone(template);
          prefs().financeTemplates = prefs().financeTemplates.filter(
            (item) => item !== template,
          );
          renderFinance();
          ctx.persistState();
          ctx.notify(ctx.translate("Шаблон удалён", "Template removed"), () => {
            prefs().financeTemplates = [
              ...(prefs().financeTemplates || []),
              before,
            ];
            renderFinance();
          });
        },
        "text-button",
      );
      remove.setAttribute("aria-label", "Удалить шаблон");
      wrap.append(button, remove);
      templateList.append(wrap);
    }
    financeJournal?.render();
    const categoryHost = $("#finance-categories");
    if (!monthlyBudget) {
      categoryHost.append(
        make(
          "small",
          "aux-note",
          "Месячные бюджеты доступны в режиме «Месяц».",
        ),
      );
      return;
    }
    categoryHost
      .querySelectorAll(".finance-budget-only")
      .forEach((node) => node.remove());
    for (const budget of (prefs().financeBudgets || []).filter(
      (item) => item.currency === state.financeCurrency,
    )) {
      if (
        [...categoryHost.children].some(
          (row) => row.dataset.category === budget.category,
        )
      )
        continue;
      const row = make("div", "finance-category-row finance-budget-only");
      row.dataset.category = budget.category;
      row.append(
        user(make("span", "finance-category-label", budget.category)),
        user(make("strong", "finance-category-amount", money(0))),
      );
      categoryHost.append(row);
    }
    for (const row of categoryHost.children) {
      row
        .querySelectorAll(".finance-budget-progress, .finance-budget-caption")
        .forEach((node) => node.remove());
      const category = row.dataset.category;
      if (!category) continue;
      const budget = (prefs().financeBudgets || []).find(
        (item) =>
          item.category === category && item.currency === state.financeCurrency,
      );
      if (!budget) continue;
      const spent = state.financeLogs
        .filter(
          (item) =>
            item.type === "expense" &&
            !item.legacyFinance &&
            (!selectedAccount || item.accountKey === selectedAccount) &&
            item.currency === budget.currency &&
            item.category === category &&
            item.date.startsWith(month),
        )
        .reduce((sum, item) => sum + item.amount, 0);
      const progress = make("progress", "finance-budget-progress");
      progress.max = budget.limit;
      progress.value = Math.min(spent, budget.limit);
      progress.setAttribute(
        "aria-label",
        category + " · " + money(spent) + " / " + money(budget.limit),
      );
      row.append(
        progress,
        user(
          make(
            "small",
            "finance-budget-caption",
            ctx.translate("Осталось: ", "Remaining: ") +
              money(budget.limit - spent),
          ),
        ),
      );
    }
  }
  function rehydrateFinance() {
    if (prefs().financeLedgerVersion !== 1) {
      migrateFinance(accounts(), state.financeLogs, ctx.createId);
      prefs().financeLedgerVersion = 1;
    }
  }
  function canRemoveFinance(item) {
    const error = ledgerError(
      accounts(),
      state.financeLogs.filter((row) => row !== item),
    );
    if (error) {
      ctx.notify(error);
      return false;
    }
    return true;
  }
  rehydrateFinance();
  renderFood();
  renderProject();
  financeJournal = installFinanceJournal(ctx, {
    accounts,
    selectedAccount: () => selectedAccount,
    selectAccount,
    manageAccounts: openAccounts,
    showError: showFinanceError,
    templates: templateDetails,
  });
  renderFinance();
  return {
    readFoodRecord,
    populateFood,
    previewFood,
    renderFood,
    openCheckin,
    checkinTags,
    renderDay,
    renderProject,
    /** What is typed in the search of the project on the screen. */
    projectQuery: (project) =>
      project && project.id === lastProject ? projectSearch.value.trim() : "",
    openFinance,
    readFinanceRecord,
    readFinanceAmount: () => financeJournal.readAmount(),
    renderFinance,
    canRemoveFinance,
    /** What the saved entry changed besides itself, in words. */
    financeShift: (row) =>
      lastShift?.postedAt === row.postedAt ? lastShift.text : "",
    canUndoFinance(current, before) {
      const shift =
          lastShift?.postedAt === current.postedAt &&
          JSON.stringify(accounts()) === lastShift.after
            ? lastShift
            : null,
        next = shift ? shift.accounts : accounts();
      const rows = structuredClone(
        state.financeLogs.filter((row) => row !== current),
      );
      if (before) rows.push(before);
      for (const [key, amount] of shift?.openings || [])
        setOpening(
          rows,
          next.find((account) => account.key === key),
          amount,
          ctx.createId,
        );
      const error = ledgerError(next, rows);
      if (error) {
        ctx.notify(error);
        return false;
      }
      if (shift) {
        lastShift = null;
        prefs().financeAccounts = next;
        takeRows([...rows.filter((row) => row !== before), current]);
      }
      return true;
    },
    canRestoreFinance(item) {
      const error = ledgerError(accounts(), [...state.financeLogs, item]);
      if (error) {
        ctx.notify(error);
        return false;
      }
      return true;
    },
    financeRows: () =>
      state.financeLogs.filter(
        (row) =>
          !row.legacyFinance &&
          (!selectedAccount ||
            row.accountKey === selectedAccount ||
            row.toAccountKey === selectedAccount),
      ),
    legacyRows: () =>
      selectedAccount
        ? []
        : state.financeLogs.filter(
            (row) =>
              row.legacyFinance &&
              row.currency === state.financeCurrency &&
              inFinancePeriod(ctx.financePeriod(), row.date),
          ),
    preferredCurrency: () =>
      accounts().find((row) => row.key === selectedAccount)?.currency,
    balances: () =>
      accountBalances(accounts(), state.financeLogs, null, today()),
    rehydrate() {
      rehydrateFinance();
      ctx.renderFinances();
    },
    openSeries,
    seriesTargets,
    renameCategory(from, to) {
      for (const item of prefs().financeTemplates || [])
        if (item.category === from) item.category = to;
      for (const item of prefs().financeBudgets || [])
        if (item.category === from) item.category = to;
      prefs().financeBudgets = (prefs().financeBudgets || []).filter(
        (item, index, list) =>
          list.findIndex(
            (other) =>
              other.category === item.category &&
              other.currency === item.currency,
          ) === index,
      );
    },
    deleteCategory(name) {
      const budgets = structuredClone(
        (prefs().financeBudgets || []).filter((item) => item.category === name),
      );
      const templates = (prefs().financeTemplates || []).filter(
        (item) => item.category === name,
      );
      prefs().financeBudgets = (prefs().financeBudgets || []).filter(
        (item) => item.category !== name,
      );
      for (const item of templates) item.category = "Другое";
      return () => {
        for (const budget of budgets)
          if (
            !(prefs().financeBudgets || []).some(
              (item) =>
                item.category === budget.category &&
                item.currency === budget.currency,
            )
          )
            (prefs().financeBudgets ||= []).push(budget);
        for (const item of templates)
          if (
            (prefs().financeTemplates || []).includes(item) &&
            item.category === "Другое"
          )
            item.category = name;
      };
    },
  };
}

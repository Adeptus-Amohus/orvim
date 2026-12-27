const defaultWorkflow = {
  statuses: [
    { id: "planned", label: "План", color: "#d9a422", phase: "planned" },
    { id: "active", label: "В работе", color: "#3097be", phase: "active" },
    { id: "done", label: "Готово", color: "#349369", phase: "done" },
  ],
  priorities: [
    { id: "none", label: "Не задан", color: "#89939c", base: "none" },
    { id: "high", label: "Высокий", color: "#db7870", base: "high" },
    { id: "medium", label: "Средний", color: "#d4ad40", base: "medium" },
    { id: "low", label: "Низкий", color: "#65a17e", base: "low" },
  ],
};
export function validProjectWorkflow(value) {
  if (value == null) return true;
  return (
    typeof value === "object" &&
    ["statuses", "priorities"].every(
      (key) =>
        Array.isArray(value[key]) &&
        value[key].length >= (key === "statuses" ? 2 : 1) &&
        value[key].length <= 12 &&
        new Set(value[key].map((x) => x?.id)).size === value[key].length &&
        value[key].every(
          (x) =>
            x &&
            typeof x.id === "string" &&
            /^(planned|active|done|none|high|medium|low|s-\d+|p-\d+)$/.test(
              x.id,
            ) &&
            typeof x.label === "string" &&
            x.label.trim().length > 0 &&
            x.label.length <= 40 &&
            /^#[0-9a-f]{6}$/i.test(x.color) &&
            (key === "statuses"
              ? ["planned", "active", "done"].includes(x.phase)
              : ["none", "high", "medium", "low"].includes(x.base)),
        ),
    ) &&
    value.statuses.some((x) => x.phase === "done") &&
    value.statuses.some((x) => x.phase !== "done")
  );
}
export function workflowFor(project) {
  return (
    (validProjectWorkflow(project?.workflow) && project?.workflow) ||
    defaultWorkflow
  );
}
export function workflowStatus(item, workflow) {
  const current = workflow.statuses.find((x) => x.id === item.workflowStatus);
  if (item.done)
    return current?.phase === "done"
      ? current
      : workflow.statuses.find((x) => x.phase === "done");
  return (
    (current?.phase !== "done" && current) ||
    workflow.statuses.find(
      (x) => x.id === item.previousWorkflowStatus && x.phase !== "done",
    ) ||
    workflow.statuses.find(
      (x) => x.phase === (item.status === "active" ? "active" : "planned"),
    ) ||
    workflow.statuses.find((x) => x.phase !== "done")
  );
}
export function normalizeWorkflowItem(item, workflow) {
  const current = workflow.statuses.find((x) => x.id === item.workflowStatus);
  if (item.done && current && current.phase !== "done")
    item.previousWorkflowStatus = current.id;
  const status = workflowStatus(item, workflow);
  item.workflowStatus = status.id;
  item.status = status.phase;
}
export function workflowPriority(item, workflow) {
  return (
    workflow.priorities.find((x) => x.id === item.workflowPriority) ||
    workflow.priorities.find((x) => x.base === (item.priority || "none")) ||
    workflow.priorities[0]
  );
}
export function priorityRank(entry, workflow) {
  return entry.id === "none"
    ? null
    : workflow.priorities
        .filter((x) => x.id !== "none")
        .findIndex((x) => x.id === entry.id) + 1;
}
export function priorityLabel(entry, workflow) {
  const rank = priorityRank(entry, workflow);
  return rank == null ? entry.label : `${rank} · ${entry.label}`;
}
export function installProjectWorkflow(ctx, dialog) {
  const { make, action, listen, $ } = ctx;
  const t = (ru, en) => {
    // The first English word stays: opening a window must not reword the rest.
    ctx.translations[ru] ??= en;
    return ctx.translate(ru, en);
  };
  const form = dialog(
    "project-workflow-dialog",
    t("Этапы и приоритеты", "Stages and priorities"),
  );
  const content = make("div", "workflow-editor"),
    error = make("p", "error");
  error.hidden = true;
  let project,
    draft,
    original,
    mappings = {},
    mappingVisible = false;
  const items = () =>
    [...ctx.tasks, ...ctx.events].filter((x) => x.context === project.name);
  function needsMapping() {
    return items().some((item) => {
      const status = workflowStatus(item, original),
        priority = workflowPriority(item, original);
      return (
        !draft.statuses.some(
          (x) => x.id === status.id && (x.phase === "done") === !!item.done,
        ) || !draft.priorities.some((x) => x.id === priority.id)
      );
    });
  }
  function render() {
    content.replaceChildren();
    const copyLabel = make(
      "label",
      "workflow-copy",
      t("Скопировать из проекта…", "Copy from project…"),
    );
    const source = make("select");
    source.setAttribute("aria-label", copyLabel.textContent);
    const empty = make("option", "", t("Выберите проект", "Choose a project"));
    empty.value = "";
    source.append(empty);
    for (const p of ctx.projects.filter((x) => x.id !== project.id)) {
      const opt = make("option", "", p.name);
      opt.value = String(p.id);
      source.append(opt);
    }
    listen(source, "change", () => {
      const p = ctx.projects.find((x) => String(x.id) === source.value);
      if (!p) return;
      draft = structuredClone(workflowFor(p));
      mappings = {};
      mappingVisible = true;
      render();
    });
    copyLabel.append(source);
    content.append(copyLabel);
    if (draft.statuses.filter((x) => x.phase === "done").length > 1)
      content.append(
        make(
          "p",
          "muted",
          t(
            "В старых настройках несколько завершающих этапов. Оставьте один; выполненные задачи сохранят выполнение.",
            "Legacy settings contain multiple completion stages. Keep one; completed tasks remain completed.",
          ),
        ),
      );
    for (const key of ["statuses", "priorities"]) {
      const block = make("section", "workflow-group");
      block.append(
        make(
          "h3",
          "",
          key === "statuses"
            ? t("Этапы", "Stages")
            : t("Приоритеты · 1 — самый высокий", "Priorities · 1 is highest"),
        ),
      );
      for (const [index, entry] of draft[key].entries()) {
        const row = make("div", "workflow-row"),
          name = make("input"),
          color = make("input"),
          stored = entry.label,
          shown = ctx.appWords(stored);
        name.value = shown;
        name.maxLength = 40;
        name.required = true;
        name.setAttribute("aria-label", t("Название", "Name"));
        color.type = "color";
        color.value = entry.color;
        color.setAttribute("aria-label", t("Цвет", "Color"));
        // Left as shown, the app's own name stays the word kept with the project.
        listen(
          name,
          "input",
          () => (entry.label = name.value === shown ? stored : name.value),
        );
        listen(color, "input", () => (entry.color = color.value));
        row.append(name, color);
        if (key === "statuses") {
          const label = make(
              "label",
              "workflow-final",
              t("Завершающий этап", "Completion stage"),
            ),
            check = make("input");
          check.type = "checkbox";
          check.checked = entry.phase === "done";
          check.disabled =
            !check.checked && draft.statuses.some((x) => x.phase === "done");
          listen(check, "change", () => {
            entry.phase = check.checked ? "done" : "planned";
            render();
          });
          label.prepend(check);
          row.append(label);
        } else
          row.append(
            make(
              "span",
              "workflow-rank",
              String(priorityRank(entry, draft) ?? "—"),
            ),
          );
        const controls = make("div", "workflow-order");
        for (const [label, step] of [
          ["↑", -1],
          ["↓", 1],
        ]) {
          const move = action(
            label,
            () => {
              const next = index + step;
              [draft[key][index], draft[key][next]] = [
                draft[key][next],
                draft[key][index],
              ];
              render();
            },
            "button",
          );
          move.setAttribute(
            "aria-label",
            step < 0 ? t("Выше", "Move up") : t("Ниже", "Move down"),
          );
          move.disabled = index + step < 0 || index + step >= draft[key].length;
          controls.append(move);
        }
        const remove = action(
          "×",
          () => {
            draft[key] = draft[key].filter((x) => x !== entry);
            mappingVisible = needsMapping();
            render();
          },
          "button workflow-remove",
        );
        remove.setAttribute("aria-label", t("Удалить", "Delete"));
        remove.disabled = key === "priorities" && entry.id === "none";
        controls.append(remove);
        row.append(controls);
        block.append(row);
      }
      const add = action(
        t("+ Добавить", "+ Add"),
        () => {
          draft[key].push(
            key === "statuses"
              ? {
                  id: "s-" + ctx.createId(),
                  label: t("Новый этап", "New stage"),
                  color: "#89939c",
                  phase: "planned",
                }
              : {
                  id: "p-" + ctx.createId(),
                  label: t("Новый приоритет", "New priority"),
                  color: "#89939c",
                  base: "medium",
                },
          );
          render();
        },
        "text-button",
      );
      add.disabled = draft[key].length >= 12;
      block.append(add);
      content.append(block);
    }
    if (mappingVisible && items().length) {
      const block = make("section", "workflow-mapping");
      block.append(
        make(
          "h3",
          "",
          t(
            "Куда перенести существующие задачи?",
            "Where should existing tasks go?",
          ),
        ),
        make(
          "p",
          "muted",
          t(
            "Слева — текущие этапы и приоритеты задач, справа — какими они станут после сохранения. Выберите замену для каждой строки. Задачи не удаляются, выполненные останутся выполненными.",
            "The left side shows current stages and priorities; the right side shows their values after saving. Choose a replacement for each row. No tasks are deleted, and completed tasks stay completed.",
          ),
        ),
      );
      for (const key of ["statuses", "priorities"]) {
        const section = make("section", "workflow-map-group");
        section.append(
          make(
            "h4",
            "",
            key === "statuses"
              ? t("Этапы задач", "Task stages")
              : t("Приоритеты задач", "Task priorities"),
          ),
        );
        for (const old of original[key]) {
          const count = items().filter(
            (x) =>
              (key === "statuses"
                ? workflowStatus(x, original)
                : workflowPriority(x, original)
              ).id === old.id,
          ).length;
          if (!count) continue;
          const label = make("label", "workflow-map-row"),
            select = make("select"),
            oldName = ctx.appWords(old.label);
          // The row holds both sides and a count: read together they make no
          // sense, so the list is called by the stage or priority it replaces.
          select.setAttribute(
            "aria-label",
            t(`Заменить «${oldName}» на`, `Replace “${oldName}” with`),
          );
          const choices = draft[key].filter(
            (x) =>
              key !== "statuses" ||
              (x.phase === "done") === (old.phase === "done"),
          );
          for (const entry of choices) {
            const opt = make("option", "", entry.label);
            opt.value = entry.id;
            select.append(opt);
          }
          const token = key + old.id;
          const match =
            choices.find((x) => x.id === old.id) ||
            choices.find((x) => x.label === old.label) ||
            choices[0];
          select.value =
            mappings[token] && choices.some((x) => x.id === mappings[token])
              ? mappings[token]
              : match?.id || "";
          mappings[token] = select.value;
          listen(select, "change", () => (mappings[token] = select.value));
          const from = make("span", "workflow-map-current");
          from.append(
            make("small", "muted", t("Сейчас", "Currently")),
            make("strong", "", old.label),
            make("small", "muted", t("Записей: ", "Records: ") + count),
          );
          const to = make("span", "workflow-map-target");
          to.append(
            make("small", "muted", t("После сохранения", "After saving")),
            select,
          );
          label.append(from, make("span", "workflow-map-arrow", "→"), to);
          section.append(label);
        }
        block.append(section);
      }
      content.prepend(block);
    }
    save.textContent =
      mappingVisible && items().length
        ? t("Применить перенос и сохранить", "Apply changes and save")
        : t("Сохранить", "Save");
  }
  const save = make("button", "button button-primary", t("Сохранить", "Save"));
  save.type = "submit";
  const actions = make("div", "dialog-actions");
  actions.append(save);
  form.append(content, error, actions);
  listen(form, "submit", (event) => {
    event.preventDefault();
    for (const key of ["statuses", "priorities"])
      draft[key].forEach((x) => (x.label = x.label.trim()));
    if (
      !validProjectWorkflow(draft) ||
      draft.statuses.filter((x) => x.phase === "done").length !== 1
    ) {
      error.textContent = t(
        "Нужны названия, ровно один завершающий и хотя бы один незавершающий этап. Не более 12 вариантов.",
        "Use names, exactly one completion stage and at least one open stage. Up to 12 choices.",
      );
      error.hidden = false;
      return;
    }
    if (items().length && !mappingVisible && needsMapping()) {
      mappingVisible = true;
      render();
      return;
    }
    for (const item of items()) {
      const oldStatus = workflowStatus(item, original),
        oldPriority = workflowPriority(item, original);
      const status =
        draft.statuses.find(
          (x) =>
            x.id === mappings["statuses" + oldStatus.id] &&
            (x.phase === "done") === !!item.done,
        ) || workflowStatus(item, draft);
      const priority =
        draft.priorities.find(
          (x) => x.id === mappings["priorities" + oldPriority.id],
        ) || workflowPriority(item, draft);
      item.workflowStatus = status.id;
      item.status = status.phase;
      item.workflowPriority = priority.id;
      item.priority = priority.base;
      const previous =
        mappings["statuses" + item.previousWorkflowStatus] ||
        item.previousWorkflowStatus;
      item.previousWorkflowStatus = draft.statuses.find(
        (x) => x.id === previous && x.phase !== "done",
      )?.id;
    }
    project.workflow = structuredClone(draft);
    ctx.persistState();
    ctx.closeDialog();
    ctx.renderTasks();
    ctx.renderCalendar();
    ctx.renderProjects();
  });
  const gear = action(
    "",
    (event) => {
      project = ctx.projects.find(
        (p) => p.id === ctx.snapshotData().selectedProjectId,
      );
      if (!project) return;
      original = structuredClone(workflowFor(project));
      draft = structuredClone(original);
      // Preserve legacy data on read; enforce the single final stage only on explicit save.
      if (!draft.priorities.some((x) => x.id === "none"))
        draft.priorities.push(structuredClone(defaultWorkflow.priorities[0]));
      mappings = {};
      mappingVisible = false;
      error.hidden = true;
      const openedAs = JSON.stringify(draft);
      form.parentElement.hasUnsaved = () => JSON.stringify(draft) !== openedAs;
      render();
      ctx.openDialog("project-workflow-dialog", event.currentTarget);
      ctx.services.refreshIcons(form);
    },
    "button project-workflow-open",
  );
  gear.id = "project-workflow-open";
  gear.setAttribute(
    "aria-label",
    t("Этапы и приоритеты проекта", "Project stages and priorities"),
  );
  const icon = make("i");
  icon.dataset.lucide = "settings";
  icon.setAttribute("aria-hidden", "true");
  gear.append(icon);
  $("#project-task-add").after(gear);
}

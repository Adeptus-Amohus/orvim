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
  const phase = item.done
    ? "done"
    : item.status === "active"
      ? "active"
      : "planned";
  return (
    workflow.statuses.find(
      (x) => x.id === item.workflowStatus && x.phase === phase,
    ) ||
    workflow.statuses.find((x) => x.phase === phase) ||
    workflow.statuses.find((x) =>
      item.done ? x.phase === "done" : x.phase !== "done",
    )
  );
}
export function workflowPriority(item, workflow) {
  return (
    workflow.priorities.find(
      (x) =>
        x.id === item.workflowPriority && x.base === (item.priority || "none"),
    ) ||
    workflow.priorities.find((x) => x.base === (item.priority || "none")) ||
    workflow.priorities[0]
  );
}
export function installProjectWorkflow(ctx, dialog) {
  const { make, action, listen, $ } = ctx,
    t = (ru, en) => {
      ctx.translations[ru] = en;
      return ctx.translate(ru, en);
    };
  const form = dialog(
    "project-workflow-dialog",
    t("Статусы и приоритеты", "Statuses and priorities"),
  );
  const content = make("div", "workflow-editor"),
    error = make("p", "error");
  error.hidden = true;
  let project, draft;
  function render() {
    content.replaceChildren();
    for (const key of ["statuses", "priorities"]) {
      const block = make("section", "workflow-group");
      block.append(
        make(
          "h3",
          "",
          key === "statuses"
            ? t("Статусы", "Statuses")
            : t("Приоритеты", "Priorities"),
        ),
      );
      for (const entry of draft[key]) {
        const row = make("div", "workflow-row"),
          name = make("input"),
          color = make("input"),
          meaning = make("select");
        name.value = entry.label;
        name.maxLength = 40;
        name.required = true;
        name.setAttribute("aria-label", t("Название", "Name"));
        color.type = "color";
        color.value = entry.color;
        color.setAttribute("aria-label", t("Цвет", "Color"));
        const choices =
          key === "statuses"
            ? [
                ["planned", t("Не начато", "Not started")],
                ["active", t("В работе", "In progress")],
                ["done", t("Завершено", "Completed")],
              ]
            : [
                ["none", t("Без уровня", "No rank")],
                ["high", t("Высокий", "High")],
                ["medium", t("Средний", "Medium")],
                ["low", t("Низкий", "Low")],
              ];
        for (const [value, label] of choices) {
          const opt = make("option", "", label);
          opt.value = value;
          meaning.append(opt);
        }
        meaning.value = entry[key === "statuses" ? "phase" : "base"];
        meaning.setAttribute(
          "aria-label",
          key === "statuses"
            ? t("Тип статуса", "Status type")
            : t("Важность", "Importance"),
        );
        listen(name, "input", () => (entry.label = name.value));
        listen(color, "input", () => (entry.color = color.value));
        listen(
          meaning,
          "change",
          () => (entry[key === "statuses" ? "phase" : "base"] = meaning.value),
        );
        row.append(
          name,
          color,
          meaning,
          action(
            "×",
            () => {
              draft[key] = draft[key].filter((x) => x !== entry);
              render();
            },
            "button workflow-remove",
          ),
        );
        block.append(row);
      }
      const add = action(
        t("+ Добавить", "+ Add"),
        () => {
          draft[key].push(
            key === "statuses"
              ? {
                  id: "s-" + ctx.createId(),
                  label: t("Новый статус", "New status"),
                  color: "#89939c",
                  phase: "planned",
                }
              : {
                  id: "p-" + ctx.createId(),
                  label: t("Новый приоритет", "New priority"),
                  color: "#89939c",
                  base: "none",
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
  }
  const save = action(
    t("Сохранить", "Save"),
    () => {
      draft.statuses.forEach((x) => (x.label = x.label.trim()));
      draft.priorities.forEach((x) => (x.label = x.label.trim()));
      if (!validProjectWorkflow(draft)) {
        error.textContent = t(
          "Нужны непустые названия, хотя бы один незавершённый и один завершённый статус. Не более 12 вариантов.",
          "Use non-empty names, at least one open and one completed status, up to 12 choices.",
        );
        error.hidden = false;
        return;
      }
      project.workflow = structuredClone(draft);
      for (const item of [...ctx.tasks, ...ctx.events].filter(
        (x) => x.context === project.name,
      )) {
        const status = workflowStatus(item, draft),
          priority = workflowPriority(item, draft);
        item.workflowStatus = status.id;
        item.status = status.phase;
        item.done = status.phase === "done";
        item.workflowPriority = priority.id;
        item.priority = priority.base;
      }
      ctx.persistState();
      ctx.closeDialog();
      ctx.renderTasks();
      ctx.renderCalendar();
      ctx.renderProjects();
    },
    "button button-primary",
  );
  form.append(content, error, save);
  listen(form, "submit", (event) => {
    event.preventDefault();
    save.click();
  });
  const gear = action(
    "",
    (event) => {
      project = ctx.projects.find(
        (p) => p.id === ctx.snapshotData().selectedProjectId,
      );
      if (!project) return;
      draft = structuredClone(workflowFor(project));
      error.hidden = true;
      render();
      ctx.openDialog("project-workflow-dialog", event.currentTarget);
      ctx.services.refreshIcons(form);
    },
    "button project-workflow-open",
  );
  gear.id = "project-workflow-open";
  gear.setAttribute(
    "aria-label",
    t("Статусы и приоритеты проекта", "Project statuses and priorities"),
  );
  const icon = make("i");
  icon.dataset.lucide = "settings";
  icon.setAttribute("aria-hidden", "true");
  gear.append(icon);
  $("#project-task-add").after(gear);
}

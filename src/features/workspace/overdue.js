// Unfinished tasks from earlier days: a once-a-day offer to move them, and a
// line in the task list that opens the same window at any time.
import { overdueItems, withoutProject } from "./changes.js";
import { isTextEntry } from "./interactions.js";
import { clockText } from "./regional-format.js";
import { lifeDayStart, personalDay } from "./life-tracking-model.js";

const overdueOfferKey = "orvim-overdue-offered";
const overdueWords = {
  "Остались дела": "Unfinished tasks",
  "Эти дела не отмечены как сделанные. Перенести их?":
    "These tasks were not marked as done. Move them?",
  Сделано: "Done",
  "Не сейчас": "Not now",
  "На завтра": "To tomorrow",
  "Выбрать все": "Select all",
  "Снять все": "Clear all",
  "Не сделано раньше": "Unfinished from earlier",
};

export function installOverdue(ctx, { isBlocked }) {
  const { $, make, action, listen, root, services } = ctx;
  Object.assign(ctx.translations, overdueWords);
  const word = (ru) => ctx.translate(ru, overdueWords[ru]);
  const say = (ru, en) => ctx.translate(ru, en);
  const today = () => ctx.dateKey(new Date());
  const items = () =>
    overdueItems({ tasks: ctx.tasks, events: ctx.events }, today());

  const overlay = make("div", "overlay"),
    body = make("div", "dialog overdue-dialog"),
    head = make("div", "dialog-head"),
    title = make("h2"),
    close = action("×", ctx.dismissDialog, "close"),
    text = make("p", "aux-note"),
    toggle = action("", toggleAll, "text-button overdue-toggle"),
    list = make("div", "overdue-list"),
    actions = make("div", "dialog-actions"),
    later = action("", ctx.closeDialog, "button"),
    tomorrow = action("", () => move(1), "button"),
    now = action("", () => move(0), "button button-primary");
  overlay.id = "overdue-dialog";
  overlay.hidden = true;
  body.setAttribute("role", "dialog");
  body.setAttribute("aria-modal", "true");
  title.id = "overdue-dialog-title";
  body.setAttribute("aria-labelledby", title.id);
  close.setAttribute("aria-label", "Закрыть");
  head.append(title, close);
  actions.append(later, tomorrow, now);
  body.append(head, text, toggle, list, actions);
  overlay.append(body);
  root.append(overlay);
  ctx.installBackdropClose(overlay);

  const line = action(
    "",
    (event) => open(event.currentTarget),
    "text-button overdue-line",
  );
  line.id = "overdue-open";
  line.hidden = true;
  $("#task-list").before(line);

  let enabled = false,
    skipped = new Set(),
    shown = "";
  const keyOf = ({ kind, item }) => kind + ":" + item.id;
  const chosen = () => items().filter((row) => !skipped.has(keyOf(row)));

  const signature = (rows) =>
    JSON.stringify(
      rows.map((row) => [keyOf(row), row.day, row.item.title, row.item.start]),
    );
  /** Widgets, sync and undo change records while the window is open. */
  function refresh() {
    if (overlay.hidden) return;
    const rows = items();
    if (!rows.length) ctx.closeDialog();
    else if (signature(rows) !== shown) render();
  }
  function redraw() {
    ctx.renderTasks();
    // Outside the home page nothing else draws this list anew.
    renderLine();
    ctx.renderCalendar();
    ctx.renderProjects();
    ctx.persistState();
  }
  function renderLine() {
    refresh();
    const count = items().length;
    line.hidden = !count || !ctx.isTodayShown();
    line.textContent = word("Не сделано раньше") + " · " + count;
  }
  function renderActions() {
    const count = chosen().length,
      total = items().length;
    now.disabled = tomorrow.disabled = !count;
    now.textContent =
      say("На сегодня", "To today") + (count ? " · " + count : "");
    tomorrow.textContent = word("На завтра");
    later.textContent = word("Не сейчас");
    toggle.hidden = total < 4;
    toggle.textContent = word(count === total ? "Снять все" : "Выбрать все");
  }
  function render() {
    const rows = items();
    shown = signature(rows);
    title.textContent = word("Остались дела") + " · " + rows.length;
    text.textContent = word(
      "Эти дела не отмечены как сделанные. Перенести их?",
    );
    list.replaceChildren(
      ...rows.map((row) => {
        const { item } = row,
          node = make("div", "overdue-row"),
          label = make("label", "overdue-choice"),
          box = make("input"),
          copy = make("span", "overdue-copy"),
          name = make("span", "overdue-name", item.title),
          done = action("", () => complete(row), "button overdue-done");
        box.type = "checkbox";
        box.checked = !skipped.has(keyOf(row));
        name.dataset.userContent = "";
        const details = make("small", "aux-note");
        details.dataset.userContent = "";
        details.textContent = [
          ctx.shortDate(row.day),
          clockText(item.start),
          withoutProject(item.context) ? "" : item.context,
        ]
          .filter(Boolean)
          .join(" · ");
        copy.append(name, details);
        label.append(box, copy);
        done.textContent = word("Сделано");
        done.setAttribute("aria-label", word("Сделано") + ": " + item.title);
        listen(box, "change", () => {
          if (box.checked) skipped.delete(keyOf(row));
          else skipped.add(keyOf(row));
          renderActions();
        });
        node.append(label, done);
        return node;
      }),
    );
    renderActions();
    ctx.fitDialog();
  }
  function toggleAll() {
    const rows = items();
    skipped =
      chosen().length === rows.length ? new Set(rows.map(keyOf)) : new Set();
    render();
  }
  function complete({ item }) {
    item.done = true;
    redraw();
    if (!overlay.hidden) list.querySelector(".overdue-done")?.focus();
    ctx.notify(say("Сделано: ", "Done: ") + item.title, () => {
      item.done = false;
      redraw();
    });
  }
  function move(days) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    const target = ctx.dateKey(date),
      moved = chosen().map(({ item }) => ({ item, before: item.date }));
    if (!moved.length) return;
    for (const { item } of moved) item.date = target;
    ctx.closeDialog();
    redraw();
    ctx.notify(
      (days
        ? say("Перенесено на завтра: ", "Moved to tomorrow: ")
        : say("Перенесено на сегодня: ", "Moved to today: ")) + moved.length,
      () => {
        for (const { item, before } of moved)
          // A later edit of the date wins over the undo.
          if (item.date === target) item.date = before;
        redraw();
      },
    );
  }
  function open(opener) {
    if (!items().length) return false;
    skipped = new Set();
    render();
    return ctx.openDialog("overdue-dialog", opener);
  }

  function offeredToday() {
    try {
      return globalThis.localStorage?.getItem(overdueOfferKey) === today();
    } catch {
      return false;
    }
  }
  /**
   * Ask once a day, on whatever page the app opens, and never over a window or
   * a text that is being typed.
   */
  function offer() {
    if (
      !enabled ||
      document.hidden ||
      isBlocked() ||
      ctx.hasDialog() ||
      isTextEntry(document.activeElement) ||
      // With a later start of the day the night still belongs to yesterday.
      // A day that starts in the evening leaves no such night.
      (lifeDayStart(ctx.extraState) < 720 &&
        personalDay(Date.now(), ctx.extraState) !== today()) ||
      offeredToday() ||
      !open()
    )
      return false;
    try {
      globalThis.localStorage?.setItem(overdueOfferKey, today());
    } catch {
      /* without storage the offer simply appears again */
    }
    return true;
  }
  const afterTutorial = () => offer();
  window.addEventListener("orvim:tutorial-closed", afterTutorial);
  services.refreshIcons(overlay);
  renderLine();

  return {
    renderLine,
    offer,
    enable() {
      enabled = true;
      return offer();
    },
    dispose() {
      window.removeEventListener("orvim:tutorial-closed", afterTutorial);
    },
  };
}

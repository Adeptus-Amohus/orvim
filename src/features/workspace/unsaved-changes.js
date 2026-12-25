// Closing a window by ×, a tap outside, Escape or Back must not drop what was
// typed there without a word. "Cancel" stays an explicit way to drop it.
const unsavedFields =
  'input:not([type="search"]):not([type="file"]):not([type="hidden"]):not([type="button"]):not([type="submit"]),textarea,select,[contenteditable]:not([contenteditable="false"])';
// These keep a draft on their own, or only pick what to do with saved records.
const untrackedDialogs = new Set([
  "ai-dialog",
  "archive-item-dialog",
  "food-repeat-dialog",
  "training-batch-delete-dialog",
  "training-plan-update-dialog",
  "training-link-dialog",
]);
const unsavedWords = {
  "Закрыть без сохранения?": "Close without saving?",
  "Изменения в этом окне пропадут.": "Changes in this window will be lost.",
  "Не сохранять": "Discard",
  "Вернуться к правке": "Keep editing",
};
const unsavedValue = (field) =>
  field.type === "checkbox" || field.type === "radio"
    ? String(field.checked)
    : String("value" in field ? field.value : field.textContent).trim();

export function installUnsavedChanges({
  root,
  make,
  action,
  listen,
  translate,
  registerBackLayer,
}) {
  let overlay = null,
    edits = new Map(),
    parked = null,
    discard = null,
    covered = null,
    returnTo = null;
  const say = (ru) => translate(ru, unsavedWords[ru]);
  // A window that redraws its rows tells by itself, through hasUnsaved, whether
  // anything differs from what was opened.
  const tracks = (node) =>
    Boolean(node) &&
    !untrackedDialogs.has(node.id) &&
    Boolean(node.hasUnsaved || node.querySelector('button[type="submit"]'));

  const layer = make("div", "unsaved-layer"),
    card = make("div", "unsaved-card"),
    title = make("h2"),
    text = make("p", "aux-note"),
    row = make("div", "dialog-actions"),
    drop = action(
      "",
      () => {
        const close = discard;
        hide();
        close?.();
      },
      "button button-danger",
    ),
    stay = action("", keep, "button button-primary");
  layer.id = "unsaved-changes";
  layer.hidden = true;
  title.id = "unsaved-changes-title";
  text.id = "unsaved-changes-text";
  card.setAttribute("role", "alertdialog");
  card.setAttribute("aria-modal", "true");
  card.setAttribute("aria-labelledby", title.id);
  card.setAttribute("aria-describedby", text.id);
  row.append(drop, stay);
  card.append(title, text, row);
  layer.append(card);
  root.append(layer);
  const isOpen = () => !layer.hidden;

  function hide() {
    layer.hidden = true;
    discard = null;
    if (covered) covered.inert = false;
    covered = null;
  }
  function keep() {
    hide();
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
  }
  function question(close, body) {
    discard = close;
    covered = body;
    returnTo = document.activeElement;
    title.textContent = say("Закрыть без сохранения?");
    text.textContent = say("Изменения в этом окне пропадут.");
    drop.textContent = say("Не сохранять");
    stay.textContent = say("Вернуться к правке");
    if (covered) covered.inert = true;
    layer.hidden = false;
    stay.focus({ preventScroll: true });
  }
  function changed() {
    if (overlay.hasUnsaved) return overlay.hasUnsaved();
    return [...edits].some(
      ([field, edit]) =>
        edit.touched &&
        field.isConnected &&
        overlay.contains(field) &&
        unsavedValue(field) !== edit.base,
    );
  }
  function touch(event) {
    const field = event.target;
    if (!overlay?.contains(field) || !field.matches?.(unsavedFields)) return;
    // Saved the moment it changes, so there is nothing to lose.
    if ("instantSave" in field.dataset) return;
    const edit = edits.get(field);
    if (edit) edit.touched = true;
    // A row added after opening starts empty.
    else edits.set(field, { base: "", touched: true });
  }
  listen(root, "input", touch, true);
  listen(root, "change", touch, true);
  listen(root, "focusin", ({ target }) => {
    // Values filled in after opening are not the user's changes.
    if (!overlay?.contains(target) || !target.matches?.(unsavedFields)) return;
    if (!edits.get(target)?.touched)
      edits.set(target, { base: unsavedValue(target), touched: false });
  });
  listen(
    root,
    "submit",
    () => {
      // A window that stays open after saving clears or refills its fields.
      const before = new Map(
        [...edits.keys()].map((f) => [f, unsavedValue(f)]),
      );
      queueMicrotask(() => {
        // A field emptied by the submit means the record was saved, so the
        // date or type left beside it for the next one is saved as well.
        const saved = [...before].some(
          ([field, value]) => value && !unsavedValue(field),
        );
        for (const [field, value] of before)
          if (saved || unsavedValue(field) !== value)
            edits.set(field, { base: unsavedValue(field), touched: false });
      });
    },
    true,
  );
  listen(layer, "keydown", (event) => {
    if (event.key !== "Tab") return;
    event.preventDefault();
    (document.activeElement === stay ? drop : stay).focus();
  });
  registerBackLayer(isOpen, keep);
  // A panel of a page is not a window, but it closes with the same question.
  listen(root, "life-os:unsaved", (event) => {
    event.preventDefault();
    if (!isOpen()) question(event.detail, root.querySelector(".app"));
  });

  return {
    tracks,
    isOpen,
    dirty: () => Boolean(overlay) && tracks(overlay) && changed(),
    opened(node) {
      const kept = parked?.overlay === node ? parked.edits : null;
      if (kept) parked = null;
      overlay = node;
      edits = new Map();
      if (!tracks(node)) return;
      for (const field of node.querySelectorAll(unsavedFields)) {
        const old = kept?.get(field),
          value = unsavedValue(field);
        // A form filled for another record is a new start.
        edits.set(
          field,
          old?.touched && old.value === value
            ? old
            : { base: value, touched: false },
        );
      }
    },
    /** Another window took over; an unfinished form may come back later. */
    switched() {
      if (!overlay) return;
      for (const [field, edit] of edits) edit.value = unsavedValue(field);
      parked = { overlay, edits };
    },
    closed() {
      if (isOpen()) hide();
      overlay = null;
      edits = new Map();
    },
    /** Asks first when there is something to lose. */
    ask(close) {
      if (isOpen()) return true;
      if (!overlay || !tracks(overlay) || !changed()) return false;
      question(close, overlay.querySelector(".dialog"));
      return true;
    },
  };
}

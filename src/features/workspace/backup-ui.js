import { errorText } from "./ui-language.js";
import { momentText } from "./regional-format.js";
export function installBackupSettings(ctx, panel, ui) {
  const { make, action, services } = ctx;
  Object.assign(ctx.translations, {
    "Открывать эту копию на этом телефоне по отпечатку":
      "Open this backup on this phone with a fingerprint",
    "Открыть отпечатком": "Open with fingerprint",
    "Выгрузка для ИИ": "Export for AI",
    "Пароль архива": "Archive password",
    "Например: кличка кота + год свадьбы":
      "For example: cat's name + wedding year",
    "Архив ZIP с паролем (AES-256) и одним текстовым файлом: записи за период без изображений и ключей API. Откройте его на компьютере в 7-Zip или WinRAR (обычный проводник Windows и многие файловые менеджеры телефона такой архив не откроют) и передайте ИИ файл или пароль — когда решите сами. Внутри уже есть просьба к ИИ оценить период.":
      "A password-protected ZIP (AES-256) with one text file: records for the period without images or API keys. Open it on a computer with 7-Zip or WinRAR (Windows Explorer and many phone file managers cannot open it) and give the AI the file or the password when you decide. It already contains a request for the AI to review the period.",
    "Эта копия открывается на другом устройстве. Сохраните пароль отдельно: без него восстановить данные нельзя. Подсказку видно без пароля — не пишите в неё сам пароль. Ключи API не включаются.":
      "This backup opens on another device. Keep the password separately: without it the data cannot be restored. The hint is visible without the password — do not put the password in it. API keys are not included.",
    Выгрузить: "Export",
    "Текст за период в архиве ZIP с паролем — для итоговой оценки":
      "Records for a period in a password-protected ZIP — for an overall review",
    "Сохранить выгрузку": "Save export",
    Период: "Period",
    "Последний месяц": "Last month",
    "Последние 3 месяца": "Last 3 months",
    "Последний год": "Last year",
    "Всё время": "All time",
    "Подсказка к паролю — видна без пароля, необязательно":
      "Password hint — visible without the password, optional",
    "Создать копию": "Create backup",
    Позже: "Later",
    "Сохранение отменено. Выгрузка не записана.":
      "Saving canceled. The export was not written.",
    "Сохранить копию": "Save a backup",
    "Открыть копию": "Open backup",
    "Введите пароль, затем проверьте содержимое копии перед восстановлением. До подтверждения данные не меняются.":
      "Enter the password, then review the backup before restoring. Data stays unchanged until confirmation.",
    "Резервная копия": "Backup",
    "Выберите файл копии до 160 МБ.": "Choose a backup file up to 160 MB.",
    "Из файла JSON — с паролем или без":
      "From a JSON file — with or without a password",
    "Все записи и изображения, с паролем":
      "All records and images, password protected",
    "Восстановить данные": "Restore data",
    "Из сохранённой копии с паролем": "From a password-protected backup",
    "Выбрать файл": "Choose file",
    "Таблица для анализа": "Analysis spreadsheet",
    "Для Excel · без изображений и настроек":
      "For Excel · no images or settings",
    "Скачать CSV": "Download CSV",
    "История восстановления": "Restore history",
    "Вернуть прежние записи": "Go back to earlier records",
    "Открыть копии": "Open backups",
    "Дополнительные форматы": "Other formats",
    "Как работает история восстановления?": "How does restore history work?",
    "Копий пока нет — появятся после изменений":
      "No backups yet — created after changes",
    "JSON без пароля для переноса данных. Эти файлы не зашифрованы.":
      "Unencrypted JSON for transferring data. These files have no password protection.",
  });
  const card = make("section", "settings-data-card backup-card"),
    summary = make("p", "aux-note"),
    historyInfo = make("p", "aux-note", "Внутренняя история изменений"),
    list = make("div", "backup-list"),
    message = make("p", "connection-status"),
    importStatus = make("p", "connection-status");
  importStatus.setAttribute("role", "status");
  message.setAttribute("role", "status");
  const form = ui.dialog("backup-manager-dialog", "Резервные копии"),
    confirm = ui.dialog("backup-confirm-dialog", "Подтвердите действие"),
    copy = make("p"),
    text = make("input"),
    confirmStatus = make("p", "connection-status");
  text.placeholder = "Введите Orvim";
  let execute = null;
  const go = action(
    "Подтвердить",
    async () => {
      if (text.value !== "Orvim") {
        confirmStatus.textContent = "Введите Orvim для подтверждения.";
        return;
      }
      go.disabled = true;
      try {
        await execute();
        ctx.closeDialog();
        await refresh();
      } catch (error) {
        confirmStatus.textContent = errorText(error);
      } finally {
        go.disabled = false;
      }
    },
    "button button-primary",
  );
  confirm.append(copy, text, confirmStatus, go);
  confirm.onsubmit = (e) => e.preventDefault();
  function confirmation(description, handler) {
    copy.textContent = description;
    text.value = "";
    confirmStatus.textContent = "";
    execute = handler;
    ctx.openDialog("backup-confirm-dialog");
    ctx.fitDialog();
  }
  async function run(fn) {
    try {
      message.textContent = "Выполняем…";
      await services.flush();
      await fn();
      message.textContent = "Готово.";
      await refresh();
    } catch (error) {
      message.textContent = errorText(error);
    }
  }
  let external = { configured: false };
  let encrypted = false;
  async function refresh() {
    showLastBackup();
    if (!services.localSync) {
      summary.textContent =
        "Автоматические копии доступны в установленном приложении. В браузере используйте экспорт JSON.";
      historyInfo.textContent = "Доступна в установленном приложении";
      return;
    }
    try {
      const result = await services.backups("list");
      encrypted = Boolean(result.encrypted);
      const count = result.copies.length;
      historyInfo.textContent = count
        ? ctx.translate(
            "Orvim сам сохраняет копии после изменений и перед большим удалением. Копий: " +
              count +
              ", последняя: " +
              momentText(result.copies[0].at, ctx.displayLocale()),
            "Orvim saves backups by itself after changes and before a large deletion. Backups: " +
              count +
              ", latest: " +
              momentText(result.copies[0].at, ctx.displayLocale()),
          )
        : "Копий пока нет — появятся после изменений";
      external = services.mobile
        ? await services.platform("backupFolderStatus", {})
        : { configured: true };
      summary.textContent =
        "Страховка от случайного удаления: после изменений приложение сохраняет снимок не чаще одного раза в час. Хранятся последние " +
        result.keep +
        " снимков, а также по одному за каждый из последних " +
        (result.keepDays || 7) +
        " дней и " +
        (result.keepWeeks || 4) +
        " недель. Если ничего не менялось, новая копия не создаётся. Папка: " +
        result.folder +
        ". " +
        (result.copies[0]
          ? "Последняя копия: " +
            momentText(result.copies[0].at, ctx.displayLocale()) +
            "."
          : "Копий пока нет.") +
        (services.mobile
          ? external.configured
            ? " Внешняя папка: " + external.folder + "."
            : " Пока только внутри приложения: удаление приложения удалит эти копии."
          : " Сохраняются после удаления приложения.");
      managerSummary.textContent = summary.textContent;
      if (encrypted) {
        summary.textContent =
          "Страховка от случайного удаления. После изменений сохраняется снимок не чаще одного раза в час; без изменений копия не создаётся. Хранятся последние " +
          result.keep +
          " снимков, а также по одному за каждый из последних " +
          (result.keepDays || 7) +
          " дней и " +
          (result.keepWeeks || 4) +
          " недель. Это история состояний, а не срок в часах. При перезапуске и перед важными изменениями возможен дополнительный снимок. Копии зашифрованы ключом устройства. Для другого устройства или переустановки создайте отдельную копию с паролем.";
        managerSummary.textContent = summary.textContent;
        folder.hidden = true;
      }
      if (result.error) message.textContent = result.error;
      list.replaceChildren();
      for (const item of result.copies) {
        const row = make("div", "backup-row");
        row.append(
          make(
            "span",
            "",
            momentText(item.at, ctx.displayLocale()) +
              " · " +
              Math.ceil(item.bytes / 1024) +
              " КБ",
          ),
          action("Восстановить", () =>
            confirmation(
              "Текущие записи будут заменены копией от " +
                momentText(item.at, ctx.displayLocale()) +
                ". Перед заменой сохранится новая копия.",
              async () => {
                await services.flush();
                const restored = await services.backups(
                  "prepareRestore",
                  item.name,
                );
                ctx.validateBackup({
                  format: "life-os-backup",
                  schemaVersion: 1,
                  ...restored,
                });
                ctx.applyDocument(restored, true);
                ctx.persistState();
                await services.flush();
              },
            ),
          ),
          action(
            "Удалить",
            () =>
              confirmation("Удалить эту резервную копию?", () =>
                services.backups("delete", item.name),
              ),
            "text-button",
          ),
        );
        list.append(row);
      }
      if (services.mobile && external.configured) {
        const result = await services.platform("backupExternalList", {});
        list.append(make("h3", "", "Во внешней папке"));
        for (const item of result.copies) {
          const row = make("div", "backup-row");
          row.append(
            make("span", "", item.name),
            action("Восстановить", () =>
              confirmation(
                "Восстановить эту внешнюю копию? Более поздние изменения будут заменены.",
                async () => {
                  await services.flush();
                  const value = await services.platform("backupExternalRead", {
                    name: item.name,
                  });
                  let parsed = JSON.parse(value.content);
                  if (parsed.format === "orvim-encrypted-backup") {
                    const decoded = await services.backups(
                      "decodeLocal",
                      undefined,
                      undefined,
                      value.content,
                    );
                    parsed = JSON.parse(decoded.content);
                  }
                  const backup = ctx.validateBackup(parsed);
                  await services.backups("create", "before-external-restore");
                  ctx.applyDocument(backup, true);
                  ctx.persistState();
                  await services.flush();
                },
              ),
            ),
            action(
              "Удалить",
              () =>
                confirmation("Удалить копию из внешней папки?", () =>
                  services.platform("backupExternalDelete", {
                    name: item.name,
                  }),
                ),
              "text-button",
            ),
          );
          list.append(row);
        }
      }
    } catch (error) {
      message.textContent = errorText(error);
    }
  }
  const folder = action(
    "Выбрать внешнюю папку",
    () =>
      run(async () => {
        const result = await services.platform("backupFolder", {});
        if (!result.configured)
          throw new Error(
            "Выбор папки отменён. Копии пока остаются внутри приложения.",
          );
        await services.backups("create", "external-setup");
      }),
    "button",
  );
  folder.hidden = !services.mobile;
  const manageCopies = action(
    "Открыть копии",
    async () => {
      await refresh();
      ctx.openDialog("backup-manager-dialog");
      ctx.fitDialog();
    },
    "button",
  );
  manageCopies.id = "open-own-backups";
  function row(title, description, control, glyph, info) {
    const entry = make("div", "settings-action-row"),
      copy = make("div", "settings-action-copy"),
      icon = make("i");
    icon.dataset.lucide = glyph;
    icon.setAttribute("aria-hidden", "true");
    copy.append(
      make("strong", "", title),
      info || make("p", "aux-note", description),
    );
    entry.append(icon, copy, control);
    return entry;
  }
  card.append(make("h3", "", "Резервная копия"));
  const managerSummary = make("p", "aux-note");
  const protectedForm = ui.dialog(
      "protected-backup-dialog",
      "Защищённая копия",
    ),
    password = make("input"),
    repeat = make("input"),
    hint = make("input"),
    period = make("select"),
    hintNote = make("p", "aux-note backup-hint"),
    protectedInfo = make("p", "aux-note"),
    protectedStatus = make("p", "connection-status"),
    fingerprintField = make("label", "backup-fingerprint"),
    fingerprint = make("input"),
    fingerprintOpen = make("button", "button");
  fingerprint.type = "checkbox";
  fingerprint.id = "backup-fingerprint";
  fingerprint.checked = true;
  fingerprintField.append(
    fingerprint,
    make("span", "", "Открывать эту копию на этом телефоне по отпечатку"),
  );
  fingerprintField.hidden = true;
  fingerprintOpen.type = "button";
  fingerprintOpen.id = "backup-fingerprint-open";
  fingerprintOpen.textContent = "Открыть отпечатком";
  fingerprintOpen.hidden = true;
  // Android only: the copy password is kept in the phone Keystore behind a
  // fingerprint. The file itself still needs the password anywhere else.
  const english = () => ctx.translate("ru", "en") === "en";
  async function fingerprintReady() {
    if (!services.mobile) return false;
    try {
      return Boolean(
        (await services.platform("fingerprintStatus", {}))?.available,
      );
    } catch {
      return false;
    }
  }
  function copyId(content) {
    try {
      const salt = JSON.parse(content)?.salt;
      return typeof salt === "string" ? salt : "";
    } catch {
      return "";
    }
  }
  fingerprintOpen.addEventListener("click", async () => {
    protectedStatus.textContent = "";
    fingerprintOpen.disabled = true;
    try {
      const result = await services.platform("fingerprintOpen", {
        id: copyId(importContent),
        english: english(),
      });
      password.value = result.password;
      protectedGo.click();
    } catch (error) {
      protectedStatus.textContent = errorText(error);
    } finally {
      fingerprintOpen.disabled = false;
    }
  });
  password.type = repeat.type = "password";
  password.maxLength = repeat.maxLength = 1024;
  password.autocomplete = repeat.autocomplete = "new-password";
  password.placeholder = "Парольная фраза — от 12 символов";
  repeat.placeholder = "Повторите пароль";
  hint.maxLength = 120;
  hint.autocomplete = "off";
  hint.placeholder = "Например: кличка кота + год свадьбы";
  hint.setAttribute("aria-label", "Подсказка к паролю");
  for (const [value, label] of [
    ["1", "Последний месяц"],
    ["3", "Последние 3 месяца"],
    ["12", "Последний год"],
    ["", "Всё время"],
  ]) {
    const option = make("option", "", label);
    option.value = value;
    period.append(option);
  }
  period.value = "3";
  period.setAttribute("aria-label", "Период выгрузки");
  const passwordField = make("label", "field"),
    repeatField = make("label", "field"),
    hintField = make("label", "field"),
    periodField = make("label", "field");
  const passwordLabel = make("span", "", "Пароль копии");
  passwordField.append(passwordLabel, password);
  repeatField.append(make("span", "", "Повторите пароль"), repeat);
  hintField.append(
    make("span", "", "Подсказка к паролю — видна без пароля, необязательно"),
    hint,
  );
  periodField.append(make("span", "", "Период"), period);
  let importContent = null,
    mode = "save";
  const backupAtKey = "orvim-protected-backup-at",
    firstSeenKey = "orvim-first-seen-at",
    snoozeKey = "orvim-backup-reminder-snooze";
  // Device-local preference; storage may be unavailable (tests, privacy mode).
  function remember(key, value) {
    try {
      globalThis.localStorage?.setItem(key, value);
    } catch {
      /* reminder state is optional */
    }
  }
  function stored(key) {
    try {
      return Number(globalThis.localStorage?.getItem(key)) || 0;
    } catch {
      return 0;
    }
  }
  if (!stored(firstSeenKey)) remember(firstSeenKey, String(Date.now()));
  function periodStart(months) {
    if (!months) return undefined;
    const date = new Date();
    date.setMonth(date.getMonth() - Number(months));
    return dateKeyOf(date);
  }
  function dateKeyOf(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return (
      date.getFullYear() +
      "-" +
      pad(date.getMonth() + 1) +
      "-" +
      pad(date.getDate())
    );
  }
  const protectedGo = action(
    "Сохранить",
    async () => {
      if (mode === "saved") {
        ctx.closeDialog();
        return;
      }
      protectedStatus.textContent = "";
      if (
        password.value.length < 12 ||
        (mode !== "open" && password.value !== repeat.value)
      ) {
        protectedStatus.textContent =
          "Нужен пароль от 12 символов; при создании оба поля должны совпадать.";
        return;
      }
      if (
        mode !== "open" &&
        hint.value.trim() &&
        hint.value.toLowerCase().includes(password.value.trim().toLowerCase())
      ) {
        protectedStatus.textContent = ctx.translate(
          "Подсказка не должна содержать сам пароль.",
          "The hint must not contain the password itself.",
        );
        return;
      }
      protectedGo.disabled = true;
      try {
        await services.flush();
        if (mode === "ai") {
          const result = await services.backups(
            "exportAi",
            hint.value,
            password.value,
            JSON.stringify({
              from: periodStart(period.value),
              language: ctx.effectiveLanguage(),
            }),
          );
          const saved = await services.saveAttachment(
            "Orvim-AI-" + dateKeyOf(new Date()) + ".zip",
            "data:application/zip;base64," + result.content,
          );
          if (saved) ctx.closeDialog();
          else
            protectedStatus.textContent =
              "Сохранение отменено. Выгрузка не записана.";
        } else if (importContent) {
          const restored = await services.backups(
            "importEncrypted",
            undefined,
            password.value,
            importContent,
          );
          const validated = ctx.validateBackup({
            format: "life-os-backup",
            schemaVersion: 1,
            ...restored,
          });
          ctx.closeDialog();
          ui.openDataSettings();
          card.closest("details").open = true;
          ctx.showBackupPreview(validated);
        } else {
          const secret = password.value,
            rememberFingerprint =
              !fingerprintField.hidden && fingerprint.checked;
          const result = await services.backups(
            "exportEncrypted",
            hint.value,
            password.value,
          );
          const saved = await services.saveFile(
            "Orvim-protected-" + ctx.dateKey(new Date()) + ".json",
            "application/json",
            result.content,
            result.token,
          );
          // The file is already written: offer only to close the dialog, so a
          // second press does not save another copy.
          const finish = (text) => {
            mode = "saved";
            passwordField.hidden =
              repeatField.hidden =
              hintField.hidden =
              fingerprintField.hidden =
                true;
            protectedGo.textContent = ctx.translate("Закрыть", "Close");
            protectedStatus.textContent = text;
          };
          if (saved) {
            remember(backupAtKey, String(Date.now()));
            showLastBackup();
            reminder.hidden = true;
            if (rememberFingerprint) {
              try {
                await services.platform("fingerprintRemember", {
                  id: copyId(result.content),
                  password: secret,
                  english: english(),
                });
              } catch (error) {
                finish(
                  ctx.translate(
                    "Копия сохранена. Отпечаток не подключён: ",
                    "Backup saved. Fingerprint not turned on: ",
                  ) + errorText(error),
                );
                await refresh().catch(() => undefined);
                ctx.fitDialog();
                return;
              }
            }
            if (result.missing) {
              finish(
                ctx.translate(
                  "Копия сохранена, но файлов в ней не хватает: ",
                  "Backup saved, but some files are missing from it: ",
                ) +
                  result.missing +
                  ctx.translate(
                    ". Их ещё нет на этом устройстве. Выполните обмен с тем, где их добавили, и сохраните копию заново.",
                    ". They are not on this device yet. Sync with the device where they were added and save the backup again.",
                  ),
              );
              await refresh().catch(() => undefined);
              ctx.fitDialog();
              return;
            }
            ctx.closeDialog();
          } else
            protectedStatus.textContent =
              "Сохранение отменено. Копия не записана.";
        }
        await refresh();
      } catch (error) {
        protectedStatus.textContent = errorText(error);
      } finally {
        password.value = repeat.value = "";
        protectedGo.disabled = false;
      }
    },
    "button button-primary",
  );
  protectedForm.append(
    protectedInfo,
    periodField,
    passwordField,
    hintNote,
    repeatField,
    hintField,
    fingerprintField,
    protectedStatus,
    protectedGo,
    fingerprintOpen,
  );
  protectedForm.onsubmit = (event) => {
    event.preventDefault();
    protectedGo.click();
  };
  // Two password fields and no submit button: browsers skip implicit submit.
  for (const field of [password, repeat, hint])
    field.addEventListener("keydown", (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      if (!protectedGo.disabled) protectedGo.click();
    });
  const protectedOverlay = protectedForm.closest(".overlay");
  const protectedObserver = new MutationObserver(() => {
    if (protectedOverlay.hidden) {
      password.value = repeat.value = "";
      importContent = null;
    }
  });
  protectedObserver.observe(protectedOverlay, {
    attributes: true,
    attributeFilter: ["hidden"],
  });
  function openProtected(content = null, next = content ? "open" : "save") {
    importContent = content;
    mode = next;
    password.value = repeat.value = hint.value = "";
    protectedStatus.textContent = "";
    passwordField.hidden = false;
    repeatField.hidden = hintField.hidden = mode === "open";
    periodField.hidden = mode !== "ai";
    passwordLabel.textContent =
      mode === "ai" ? "Пароль архива" : "Пароль копии";
    const title = ctx.root.querySelector("#protected-backup-dialog-title");
    if (title)
      title.textContent =
        mode === "ai" ? "Выгрузка для ИИ" : "Защищённая копия";
    let savedHint = "";
    if (mode === "open")
      try {
        const parsed = JSON.parse(content);
        if (typeof parsed.hint === "string") savedHint = parsed.hint;
      } catch {
        savedHint = "";
      }
    fingerprintField.hidden = fingerprintOpen.hidden = true;
    fingerprintReady().then(async (ready) => {
      if (!ready || mode !== next) return;
      if (mode === "save") fingerprintField.hidden = false;
      if (mode === "open" && copyId(content))
        try {
          const found = await services.platform("fingerprintHas", {
            id: copyId(content),
          });
          fingerprintOpen.hidden = !found?.saved || importContent !== content;
        } catch {
          fingerprintOpen.hidden = true;
        }
      ctx.fitDialog();
    });
    hintNote.hidden = !savedHint;
    hintNote.textContent = savedHint
      ? ctx.translate("Подсказка: ", "Hint: ") + savedHint
      : "";
    protectedGo.textContent =
      mode === "open"
        ? "Открыть копию"
        : mode === "ai"
          ? "Сохранить выгрузку"
          : "Сохранить копию";
    protectedInfo.textContent =
      mode === "open"
        ? "Введите пароль, затем проверьте содержимое копии перед восстановлением. До подтверждения данные не меняются."
        : mode === "ai"
          ? "Архив ZIP с паролем (AES-256) и одним текстовым файлом: записи за период без изображений и ключей API. Откройте его на компьютере в 7-Zip или WinRAR (обычный проводник Windows и многие файловые менеджеры телефона такой архив не откроют) и передайте ИИ файл или пароль — когда решите сами. Внутри уже есть просьба к ИИ оценить период."
          : "Эта копия открывается на другом устройстве. Сохраните пароль отдельно: без него восстановить данные нельзя. Подсказку видно без пароля — не пишите в неё сам пароль. Ключи API не включаются.";
    ctx.openDialog("protected-backup-dialog");
    ctx.fitDialog();
  }
  const saveProtected = action(
    "Сохранить",
    () => openProtected(),
    "button button-primary",
  );
  saveProtected.id = "save-protected-backup";
  const restoreProtected = action(
    "Выбрать файл",
    () => ctx.root.querySelector("#backup-file").click(),
    "button",
  );
  restoreProtected.id = "restore-protected-backup";
  const exportAi = action(
    "Выгрузить",
    () => openProtected(null, "ai"),
    "button",
  );
  exportAi.id = "export-ai-archive";
  const lastBackup = make("p", "aux-note");
  function showLastBackup() {
    const at = stored(backupAtKey);
    const when = at ? new Date(at).toLocaleDateString(ctx.displayLocale()) : "";
    lastBackup.textContent = at
      ? ctx.translate(
          "Все записи и изображения, с паролем. Последняя копия на этом устройстве: " +
            when,
          "All records and images, password protected. Last backup on this device: " +
            when,
        )
      : ctx.translate(
          "Все записи и изображения, с паролем. На этом устройстве копий ещё нет.",
          "All records and images, password protected. No backups on this device yet.",
        );
  }
  showLastBackup();
  const restoreRow = row(
    "Восстановить данные",
    "Из файла JSON — с паролем или без",
    restoreProtected,
    "rotate-ccw",
  );
  card.append(
    row(
      "Сохранить копию",
      "Все записи и изображения, с паролем",
      saveProtected,
      "shield-check",
      lastBackup,
    ),
    restoreRow,
    // Copies the app makes by itself, also right before a large deletion.
    row("Вернуть прежние записи", "", manageCopies, "history", historyInfo),
    row(
      "Выгрузка для ИИ",
      "Текст за период в архиве ZIP с паролем — для итоговой оценки",
      exportAi,
      "archive",
    ),
  );
  // Reminder: no password-protected copy on this device for 14 days.
  const reminder = make("div", "toast backup-reminder");
  reminder.setAttribute("role", "status");
  reminder.hidden = true;
  const reminderText = make("span"),
    reminderGo = action(
      "Создать копию",
      () => {
        reminder.hidden = true;
        openProtected();
      },
      "text-button",
    ),
    reminderLater = action(
      "Позже",
      () => {
        remember(snoozeKey, String(Date.now() + 3 * 86400000));
        reminder.hidden = true;
      },
      "text-button",
    );
  reminder.append(reminderText, reminderGo, reminderLater);
  (ctx.root || document.body).append(reminder);
  function recordCount() {
    const data = ctx.snapshotData?.() || {};
    return Object.values(data).reduce(
      (sum, value) => sum + (Array.isArray(value) ? value.length : 0),
      0,
    );
  }
  function checkReminder() {
    if (!services.localSync) return;
    const now = Date.now(),
      day = 86400000,
      last = stored(backupAtKey);
    if (stored(snoozeKey) > now) return;
    if (last && now - last < 14 * day) return;
    if (!last && now - stored(firstSeenKey) < 3 * day) return;
    if (recordCount() < 10) return;
    const days = Math.floor((now - last) / day);
    reminderText.textContent = last
      ? ctx.translate(
          "Копии с паролем не было " +
            days +
            " дн. Без неё данные не вернуть после переустановки или потери устройства.",
          "No password-protected backup for " +
            days +
            " days. Without one, data cannot be recovered after reinstalling or losing the device.",
        )
      : ctx.translate(
          "Копии с паролем ещё нет. Без неё данные не вернуть после переустановки или потери устройства.",
          "No password-protected backup yet. Without one, data cannot be recovered after reinstalling or losing the device.",
        );
    reminder.hidden = false;
  }
  (ctx.setTimeout || setTimeout)(checkReminder, 4000);
  if (ui.exports) {
    const restoreArea = make("div", "backup-restore-preview");
    for (const id of ["backup-preview", "backup-status", "backup-undo"]) {
      const node = ui.exports.querySelector("#" + id);
      if (node) restoreArea.append(node);
    }
    const legacyControls = ["backup-download", "export-csv", "backup-file"]
      .map((id) => ui.exports.querySelector("#" + id))
      .filter(Boolean);
    ui.exports.replaceChildren(...legacyControls);
    ui.exports.hidden = true;
    // What the file holds and the answer stand under the button that opened it.
    restoreRow.after(restoreArea);
    card.append(ui.exports);
  }
  ctx.openEncryptedBackup = openProtected;
  card.append(importStatus);
  saveProtected.disabled = !services.localSync;
  manageCopies.disabled = !services.localSync;
  form.append(
    managerSummary,
    action(
      "Создать копию сейчас",
      () => run(() => services.backups("create")),
      "button",
    ),
    list,
    message,
  );
  const wipe = action(
    "Удалить все личные данные",
    () =>
      confirmation(
        "Все записи, изображения, переписка ИИ, настройки, ключи API и внутренние резервные копии на этом устройстве будут удалены. Связь с ПК/телефоном будет разорвана: тестовые записи больше не смогут уйти через старое сопряжение. Данные на других устройствах и сохранённые отдельно файлы не удаляются. Это действие нельзя отменить.",
        async () => {
          window.dispatchEvent(new Event("life-os:before-wipe"));
          try {
            await services.flush();
            await services.lan("stop");
            if (services.mobile)
              await services
                .platform("fingerprintForget", {})
                .catch(() => undefined);
            await services.backups("wipe", "Orvim");
            window.location.reload();
          } catch (error) {
            window.dispatchEvent(new Event("life-os:wipe-failed"));
            throw error;
          }
        },
      ),
    "text-button danger",
  );
  const wipeCard = make("section", "settings-data-card settings-wipe-card");
  wipe.id = "delete-all-data";
  wipeCard.append(
    make("h3", "", "Удаление данных"),
    make(
      "p",
      "aux-note",
      "Очистить это устройство перед началом работы или убрать тестовые записи. Синхронизация отключится, записи на других устройствах останутся.",
    ),
    wipe,
  );
  panel.append(card);
  panel.append(wipeCard);
  let refreshTimer;
  const saved = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(async () => {
      await refresh();
      managerSummary.textContent = summary.textContent;
    }, 2000);
  };
  window.addEventListener("life-os:workspace-saved", saved);
  void refresh().then(() => (managerSummary.textContent = summary.textContent));
  return {
    dispose: () => {
      protectedObserver.disconnect();
      password.value = repeat.value = "";
      importContent = null;
      clearTimeout(refreshTimer);
      window.removeEventListener("life-os:workspace-saved", saved);
    },
  };
}

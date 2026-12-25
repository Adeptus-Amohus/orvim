import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/settings-data";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const context = await browser.newContext({
    viewport: { width: 1280, height: 1000 },
  }),
  p = await context.newPage(),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const nav = (name) =>
  p.locator(`[data-page="${name}"]:visible`).first().click();
const settings = async (tab) => {
  // A window opened from the settings leads back to them by itself.
  if (!(await p.locator("#settings-dialog").isVisible()))
    await p.locator('[data-open="settings-dialog"]:visible').first().click();
  await p.locator("#settings-tab-" + tab).click();
};
const disclosure = (name) =>
  p
    .locator("#settings-panel-data > .settings-disclosure")
    .filter({ has: p.locator("summary strong", { hasText: name }) });
const snap = () => p.evaluate(() => window.testRuntime.snapshot());
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      day = window.testDay;
    d.data.appearance = "light";
    d.data.activePage = "home";
    d.data.uiPreferences.financeLedgerVersion = 1;
    d.data.uiPreferences.financeAccounts = [
      {
        key: "kzt",
        name: "Основной длинный счёт",
        currency: "KZT",
        from: day,
        opening: 0,
      },
      { key: "usd", name: "А", currency: "USD", from: day, opening: 0 },
      { key: "eur", name: "Евро", currency: "EUR", from: day, opening: 0 },
    ];
    d.data.weightLogs = [
      { id: 951, date: day, kg: 80 },
      { id: 952, date: "2020-01-01", kg: 82 },
    ];
    d.data.lifePreferences = {
      ...(d.data.lifePreferences || {}),
      weight: true,
    };
    d.data.financeLogs = ["KZT", "USD", "EUR"].map((currency, i) => ({
      id: 910 + i,
      date: day,
      type: "income",
      amount: 100 * (i + 1),
      currency,
      category: "Зарплата",
      note: "Тестовый доход",
      accountKey: ["kzt", "usd", "eur"][i],
      postedAt: i + 1,
    }));
    d.data.thoughts = [
      {
        id: 901,
        title: "Закреплено",
        body: "Постоянная мысль",
        date: day,
        pinned: true,
      },
      { id: 902, title: "Первая", body: "Текст", date: day, topic: "Работа" },
      { id: 903, title: "Вторая", body: "Текст", date: day, topic: "Личное" },
      { id: 904, title: "Третья", body: "Текст", date: day, topic: "Работа" },
    ];
    for (const row of d.data.thoughts) row.context = "Личное";
    d.data.uiPreferences.thoughtOrder = [902, 903, 904];
    window.testRuntime.applyRemote(d);
  });
  await nav("life");
  await p.locator('[data-life-tab="finances"]:visible').click();
  await p.locator(".finance-accounts-toggle").click();
  assert.equal(
    await p.locator(".finance-journal .finance-account-card").count(),
    3,
  );
  assert.equal(await p.locator(".finance-currency-total").count(), 3);
  for (const [code, value] of [
    ["KZT", 100],
    ["USD", 200],
    ["EUR", 300],
  ]) {
    const text = await p
      .locator(`.finance-currency-total[data-currency="${code}"]`)
      .innerText();
    assert.ok(text.includes(String(value))); // Each currency has its own, unconverted subtotal.
  }
  await p.locator(".finance-journal .finance-account-card").nth(1).click();
  assert.equal((await snap()).data.financeCurrency, "USD");
  await p.locator(".finance-manage-accounts").click();
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 1000 });
    const edits = await p
      .locator(".finance-account-manager-row > button:first-of-type")
      .all();
    const boxes = await Promise.all(edits.map((e) => e.boundingBox()));
    assert.ok(
      Math.max(...boxes.map((b) => b.x)) - Math.min(...boxes.map((b) => b.x)) <
        2,
      "Edit actions align for short and long account names",
    );
    await p.screenshot({ path: out + `/accounts-${width}.png` });
  }
  await p.setViewportSize({ width: 1280, height: 1000 });
  // An undone deletion returns to its place in the window that is still open.
  const undoInside = async (rows, remove) => {
    const before = await rows.allInnerTexts();
    await remove();
    assert.equal(await rows.count(), before.length - 1);
    await p.getByRole("button", { name: "Отменить", exact: true }).click();
    assert.deepEqual(await rows.allInnerTexts(), before);
  };
  const accountName = p.locator("#finance-accounts-dialog input").first();
  await accountName.fill("Пустой");
  await p.locator('#finance-accounts-dialog button[type="submit"]').click();
  if (!(await p.locator("#finance-accounts-dialog").isVisible()))
    await p.locator(".finance-manage-accounts").click();
  const accountRows = p.locator(".finance-account-manager-row");
  assert.equal(await accountRows.count(), 4);
  await undoInside(accountRows, () =>
    accountRows
      .filter({ hasText: "Пустой" })
      .getByRole("button", { name: "Удалить" })
      .click(),
  );
  await p.locator("#finance-accounts-dialog .close").click();
  await p.screenshot({ path: out + "/currencies.png" });
  await p.locator("#life-overview-back").click();
  await p.locator('[data-life-tab="food"]:visible').click();
  await p.locator("#nutrition-weight").click();
  const weights = p.locator("#body-weight-dialog .life-tracking-row");
  await p
    .locator("#body-weight-dialog")
    .getByRole("button", { name: "Всё", exact: true })
    .click();
  assert.equal(await weights.count(), 2);
  await undoInside(weights, () =>
    weights.first().getByRole("button", { name: "Удалить" }).click(),
  );
  await p.locator("#body-weight-dialog .close").click();
  await nav("thoughts");
  async function ids() {
    return p
      .locator("#thoughts-list .thought-feed-note")
      .evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.thoughtId)));
  }
  async function drag(id, targetId) {
    const from = await p
        .locator(`.thought-feed-note[data-thought-id="${id}"]`)
        .boundingBox(),
      target = await p
        .locator(`.thought-feed-note[data-thought-id="${targetId}"]`)
        .boundingBox();
    await p.mouse.move(from.x + 70, from.y + 20);
    await p.mouse.down();
    await p.mouse.move(target.x + 70, target.y + 10, { steps: 10 });
    await p.mouse.up();
  }
  await drag(904, 902);
  assert.deepEqual(await ids(), [901, 904, 902, 903]);
  const ordered = (await snap()).data.uiPreferences.thoughtOrder;
  await drag(901, 903);
  assert.deepEqual((await snap()).data.uiPreferences.thoughtOrder, ordered);
  assert.match(await p.locator(".global-notice").innerText(), /Закреплённую/);
  await p.locator("#thought-feed-topic").selectOption("Работа");
  await p.locator('.thought-feed-note[data-thought-id="902"]').focus();
  await p.keyboard.press("Alt+ArrowUp");
  assert.deepEqual(await ids(), [902, 904]);
  assert.ok((await snap()).data.uiPreferences.thoughtOrder.includes(903));
  await p.reload();
  await p.waitForFunction(() => !!window.testRuntime);
  await nav("thoughts");
  assert.deepEqual(await ids(), [901, 902, 904, 903]);
  await p.screenshot({ path: out + "/thought-order.png" });
  await settings("notifications");
  const layout = await p
    .locator(".settings-notifications")
    .evaluate((e) => [...e.children].map((n) => n.id || n.className));
  assert.equal(layout[0], "notifications-permission");
  assert.ok(await p.locator(".notification-details").evaluate((e) => e.open));
  await p.locator("#notifications-enabled").uncheck();
  assert.ok(await p.locator("#notifications-permission").isEnabled());
  assert.ok(await p.locator("#notifications-schedule").isDisabled());
  await p.locator("#notifications-enabled").check();
  await p.screenshot({ path: out + "/notifications.png" });
  // The button is there only while the system does not let reminders through.
  const permission = p.locator("#notifications-permission"),
    status = p.locator("#notification-status"),
    report = (detail) =>
      p.evaluate(
        (detail) =>
          window.dispatchEvent(
            new CustomEvent("life-os:reminder-status", { detail }),
          ),
        detail,
      );
  await report({ message: "Напоминания включены.", granted: true });
  assert.ok(await permission.isHidden());
  assert.equal(await status.getAttribute("data-error"), "false");
  const refused = {
    message:
      "Уведомления выключены в Windows: Параметры → Система → Уведомления.",
    granted: false,
  };
  await report(refused);
  assert.ok(await permission.isVisible());
  assert.equal(await status.getAttribute("data-error"), "true");
  // It opens the system settings; coming back asks the system once more.
  await p.evaluate((refused) => {
    const platform = window.testServices.platform;
    window.testPermissionCalls = [];
    window.testServices.platform = async (operation, args) => {
      if (operation !== "notificationPermission")
        return platform(operation, args);
      window.testPermissionCalls.push(args);
      return args.check
        ? { message: "Напоминания включены.", granted: true }
        : refused;
    };
  }, refused);
  await permission.click();
  await p.waitForFunction(() => window.testPermissionCalls.length === 1);
  assert.equal(await status.textContent(), refused.message);
  assert.ok(await permission.isVisible());
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  await permission.waitFor({ state: "hidden" });
  assert.equal(await status.textContent(), "Напоминания включены.");
  await p.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.deepEqual(await p.evaluate(() => window.testPermissionCalls), [
    { settings: true },
    { check: true },
  ]);
  await p.locator("#settings-tab-data").click();
  assert.equal(
    await p.locator("#settings-panel-data > .settings-disclosure").count(),
    4,
  );
  await disclosure("Резервная копия").locator("> summary").click();
  assert.ok(await p.locator("#save-protected-backup").isVisible());
  assert.ok(await p.locator("#restore-protected-backup").isVisible());
  for (const id of [
    "backup-download",
    "export-csv",
    "file-transfer-export",
    "file-transfer-import",
  ])
    assert.equal(await p.locator("#" + id).isVisible(), false);
  await disclosure("Синхронизация").locator("> summary").click();
  assert.ok(await p.locator("#lan-settings").isVisible());
  await disclosure("Приложение").locator("> summary").click();
  assert.deepEqual(
    await p.locator(".application-actions > button").allTextContents(),
    ["Лицензии и уведомления", "Проверить обновление"],
  );
  assert.equal(await p.locator(".about-card > h3").innerText(), "О приложении");
  await p.evaluate(() => {
    window.testServices.updates = async () => ({
      installed: "0.4.55",
      configured: true,
      message: "Установлена актуальная версия.",
    });
  });
  await p.locator(".application-actions > button").last().click();
  await disclosure("Резервная копия").evaluate((e) => (e.open = false));
  await disclosure("Синхронизация").evaluate((e) => (e.open = false));
  await p.screenshot({ path: out + "/application.png" });
  await disclosure("Резервная копия").evaluate((e) => (e.open = true));
  const before = await snap();
  await p.evaluate(() => {
    window.backupCalls = [];
    window.backupOriginal = window.testServices.backups;
    window.testServices.backups = async (op, name, password, content) => {
      window.backupCalls.push(op);
      if (op === "importEncrypted") {
        if (password !== "correct-password") throw Error("Неверный пароль");
        return structuredClone(window.encryptedDocument);
      }
      if (op === "exportEncrypted")
        return {
          content: JSON.stringify({
            format: "orvim-encrypted-backup",
            test: true,
          }),
        };
      if (op === "create" && window.failBackup)
        throw Error("Не удалось сохранить страховочную копию");
      return window.backupOriginal(op, name, password, content);
    };
    window.testServices.saveFile = async (name, mime, content) => {
      window.savedBackup = { name, mime, content };
      return true;
    };
  });
  async function file(content) {
    await p.evaluate((text) => {
      window.testServices.openFile = async () =>
        new File([text], "test.json", { type: "application/json" });
    }, content);
    await p.locator("#restore-protected-backup").click();
  }
  const imported = structuredClone(before);
  imported.format = "life-os-backup";
  imported.schemaVersion = 1;
  imported.data.tasks[0].title = "Из обычной копии";
  delete imported.data.uiPreferences.thoughtOrder;
  await file(JSON.stringify(imported));
  await p.locator("#backup-preview:visible").waitFor();
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  await p.evaluate(() => (window.failBackup = true));
  await p.locator("#backup-preview .button-primary").click();
  await p.waitForFunction(() =>
    document
      .querySelector("#backup-status")
      .textContent.includes("страховочную"),
  );
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  await p.evaluate(() => (window.failBackup = false));
  await p.locator("#backup-preview .button-primary").click();
  await p.waitForFunction(
    () =>
      window.testRuntime.snapshot().data.tasks[0].title === "Из обычной копии",
  );
  assert.deepEqual((await snap()).data.uiPreferences.thoughtOrder, []);
  await p.locator("#backup-undo").click();
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  assert.deepEqual(
    (await snap()).data.uiPreferences.thoughtOrder,
    before.data.uiPreferences.thoughtOrder,
  );
  for (const text of [
    "{broken",
    JSON.stringify({ format: "other" }),
    JSON.stringify({
      ...imported,
      data: {
        ...imported.data,
        uiPreferences: {
          ...imported.data.uiPreferences,
          thoughtOrder: [902, 902],
        },
      },
    }),
  ]) {
    await file(text);
    await p.waitForFunction(
      () =>
        document.querySelector("#backup-preview").hidden &&
        !!document.querySelector("#backup-status").textContent,
    );
    assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  }
  async function sizedFile(content, size) {
    await p.evaluate(
      ({ content, size }) => {
        const input = document.querySelector("#backup-file"),
          file = new File([content], "size-test.json", {
            type: "application/json",
          });
        Object.defineProperty(file, "size", { value: size });
        Object.defineProperty(input, "files", {
          configurable: true,
          value: [file],
        });
        input.dispatchEvent(new Event("change", { bubbles: true }));
        delete input.files;
      },
      { content, size },
    );
  }
  await sizedFile(JSON.stringify(imported), 101 * 1024 * 1024);
  await p.waitForFunction(() =>
    document.querySelector("#backup-status").textContent.includes("100 МБ"),
  );
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  await sizedFile("{}", 161 * 1024 * 1024);
  await p.waitForFunction(() =>
    document.querySelector("#backup-status").textContent.includes("160 МБ"),
  );
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  await p.evaluate((doc) => (window.encryptedDocument = doc), before);
  await sizedFile(
    JSON.stringify({ format: "orvim-encrypted-backup", test: true }),
    110 * 1024 * 1024,
  );
  await p.locator("#protected-backup-dialog:visible").waitFor();
  const password = p
    .locator('#protected-backup-dialog input[type="password"]')
    .first();
  await password.fill("wrong-password");
  await p.locator("#protected-backup-dialog .button-primary").click();
  await p.waitForFunction(() =>
    document
      .querySelector("#protected-backup-dialog")
      .textContent.includes("Неверный пароль"),
  );
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  assert.equal(await password.inputValue(), "");
  await password.fill("correct-password");
  await p.locator("#protected-backup-dialog .button-primary").click();
  await p.locator("#backup-preview:visible").waitFor();
  assert.deepEqual((await snap()).data.tasks, before.data.tasks);
  await p.locator("#backup-preview .button-primary").click();
  await p.waitForFunction(
    () => document.querySelector("#backup-preview").hidden,
  );
  assert.deepEqual((await snap()).data.thoughts, before.data.thoughts);
  await p.locator("#save-protected-backup").click();
  const passwords = p.locator(
    '#protected-backup-dialog input[type="password"]',
  );
  await passwords.nth(0).fill("correct-password");
  await passwords.nth(1).fill("correct-password");
  await p.locator("#protected-backup-dialog .button-primary").click();
  await p.waitForFunction(() => !!window.savedBackup);
  assert.equal(
    JSON.parse((await p.evaluate(() => window.savedBackup)).content).format,
    "orvim-encrypted-backup",
  );
  await settings("connections");
  await p.locator('[data-settings-connection="ai"]').click();
  assert.equal(await p.locator(".connection-tabs").isVisible(), false);
  assert.ok(await p.locator("#ai-key").isVisible());
  await p.locator("#connections-dialog .close").click();
  await settings("data");
  await disclosure("Резервная копия").evaluate((e) => (e.open = true));
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 1000 });
    await p.screenshot({ path: out + `/data-${width}.png` });
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 1000 },
    hasTouch: true,
    isMobile: true,
  });
  const phone = await mobile.newPage();
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto("http://127.0.0.1:5180/tests/browser-harness.html?mobile=1");
  await phone.waitForFunction(() => !!window.testRuntime);
  await phone.evaluate((doc) => {
    doc.data.activePage = "thoughts";
    doc.data.thoughts = doc.data.thoughts.filter((x) => x.id !== 903);
    doc.data.uiPreferences.thoughtOrder = [902, 904];
    window.testRuntime.applyRemote(doc);
  }, before);
  await phone.locator('[data-page="thoughts"]:visible').first().click();
  const cdp = await mobile.newCDPSession(phone);
  const source = await phone
      .locator('.thought-feed-note[data-thought-id="904"] .thought-order-grip')
      .boundingBox(),
    target = await phone
      .locator('.thought-feed-note[data-thought-id="902"]')
      .boundingBox();
  const start = {
      x: source.x + source.width / 2,
      y: source.y + source.height / 2,
    },
    end = { x: target.x + target.width / 2, y: target.y + 10 };
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [start],
  });
  for (let i = 1; i <= 10; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [
        {
          x: start.x + ((end.x - start.x) * i) / 10,
          y: start.y + ((end.y - start.y) * i) / 10,
        },
      ],
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  assert.equal(
    await phone.evaluate(
      () => window.testRuntime.snapshot().data.uiPreferences.thoughtOrder[0],
    ),
    904,
  );
  assert.deepEqual(
    await phone
      .locator("#thoughts-list .thought-feed-note")
      .evaluateAll((nodes) => nodes.map((n) => Number(n.dataset.thoughtId))),
    [901, 904, 902],
  );
  await phone.screenshot({ path: out + "/thought-order-touch.png" });
  await mobile.close();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/settings-data-check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium synthetic data: multi-currency overview, account action alignment, mouse/keyboard thought ordering and pinned protection, reload, notification hierarchy, simplified settings, unified file choice, JSON validation, encrypted bridge mocked, wrong password and snapshot failure preserve records, preview/confirm/undo, protected export. Native encryption/permissions not exercised.",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

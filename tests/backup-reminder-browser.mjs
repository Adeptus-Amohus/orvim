import { chromium } from "playwright";
import assert from "node:assert/strict";

const day = 86400000;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const errors = [];
async function open(storage) {
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  await context.addInitScript((values) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    for (const [key, value] of Object.entries(values))
      localStorage.setItem(key, String(value));
  }, storage);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => !!window.testRuntime);
  // Enough personal records for the reminder to matter.
  await page.evaluate(() => {
    const snapshot = window.testRuntime.snapshot();
    snapshot.data.thoughts = Array.from({ length: 12 }, (_, i) => ({
      id: 7000 + i,
      title: "Мысль " + i,
      body: "",
      context: "Задачи без проекта",
      date: window.testDay,
    }));
    window.testRuntime.applyRemote(snapshot);
  });
  return { page, context };
}
const reminder = (page) => page.locator(".backup-reminder");
try {
  const now = Date.now();
  {
    const { page, context } = await open({
      "orvim-first-seen-at": now - 10 * day,
    });
    await page.waitForTimeout(4600);
    await assert.doesNotReject(
      reminder(page).waitFor({ state: "visible", timeout: 2000 }),
    );
    assert.match(await reminder(page).innerText(), /Копии с паролем ещё нет/);
    await reminder(page).getByText("Позже").click();
    assert.equal(await reminder(page).isHidden(), true);
    const snooze = await page.evaluate(() =>
      Number(localStorage.getItem("orvim-backup-reminder-snooze")),
    );
    assert.ok(snooze > Date.now() + 2 * 86400000, "Later snoozes for 3 days");
    await page.reload();
    await page.waitForFunction(() => !!window.testRuntime);
    await page.waitForTimeout(4600);
    assert.equal(
      await reminder(page).isHidden(),
      true,
      "Snooze survives reload",
    );
    await context.close();
  }
  {
    const { page, context } = await open({
      "orvim-first-seen-at": now - 60 * day,
      "orvim-protected-backup-at": now - 20 * day,
    });
    await page.waitForTimeout(4600);
    assert.match(await reminder(page).innerText(), /не было 20 дн\./);
    await reminder(page).getByText("Создать копию").click();
    await assert.doesNotReject(
      page
        .locator("#protected-backup-dialog")
        .waitFor({ state: "visible", timeout: 2000 }),
    );
    await context.close();
  }
  {
    const { page, context } = await open({
      "orvim-first-seen-at": now - 60 * day,
      "orvim-protected-backup-at": now - 2 * day,
    });
    await page.waitForTimeout(4600);
    assert.equal(await reminder(page).isHidden(), true, "Recent copy: quiet");
    await context.close();
  }
  {
    // Fresh install: no reminder during the first days.
    const { page, context } = await open({
      "orvim-first-seen-at": now - day,
    });
    await page.waitForTimeout(4600);
    assert.equal(await reminder(page).isHidden(), true, "New install: quiet");
    // AI export dialog: own title, hint precheck keeps passwords, no end date.
    const calls = [];
    await page.exposeFunction("recordBackupCall", (args) => calls.push(args));
    await page.evaluate(() => {
      const original = window.testServices.backups;
      window.testServices.backups = async (...args) => {
        window.recordBackupCall(args);
        if (args[0] === "exportAi")
          return { content: "UEsFBgAAAAAAAAAAAAAAAAAAAAAAAA==" };
        return original(...args);
      };
    });
    await page.locator('[data-open="settings-dialog"]:visible').first().click();
    await page.locator("#settings-tab-data").click();
    await page
      .locator("#settings-panel-data summary", { hasText: "Резервная копия" })
      .click();
    await page.locator("#export-ai-archive").click();
    const dialog = page.locator("#protected-backup-dialog");
    assert.equal(
      await dialog.locator("#protected-backup-dialog-title").innerText(),
      "Выгрузка для ИИ",
    );
    const inputs = dialog.locator("input");
    await inputs.nth(0).fill("synthetic-export-123");
    await inputs.nth(1).fill("synthetic-export-123");
    await inputs.nth(2).fill("пароль SYNTHETIC-export-123");
    await inputs.nth(2).press("Enter");
    assert.match(await dialog.innerText(), /не должна содержать сам пароль/);
    assert.equal(await inputs.nth(0).inputValue(), "synthetic-export-123");
    assert.equal(calls.length, 0, "Bad hint never reaches the backend");
    await inputs.nth(2).fill("годовая проверка");
    await inputs.nth(2).press("Enter");
    await page.waitForFunction(
      () => document.querySelector("#protected-backup-dialog")?.hidden,
    );
    const call = calls.find((args) => args[0] === "exportAi");
    assert.ok(call, "exportAi requested");
    assert.equal(call[1], "годовая проверка");
    const options = JSON.parse(call[3]);
    assert.match(options.from, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(options.to, undefined, "Planned items are included");
    // Backup dialog keeps its own title afterwards.
    await page.locator('[data-open="settings-dialog"]:visible').first().click();
    await page.locator("#settings-tab-data").click();
    if (!(await page.locator("#save-protected-backup").isVisible()))
      await page
        .locator("#settings-panel-data summary", { hasText: "Резервная копия" })
        .click();
    await page.locator("#save-protected-backup").click();
    assert.equal(
      await dialog.locator("#protected-backup-dialog-title").innerText(),
      "Защищённая копия",
    );
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Backup reminder: never/old/recent/new-install, snooze, AI export dialog PASS",
  );
} finally {
  await browser.close();
}

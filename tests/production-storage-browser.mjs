import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// Run against `vite preview --port 5182`, not the mocked browser harness.
const out = process.env.PROJECT_QA_DIR || ".artifacts/production-storage";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    locale: "ru-RU",
    timezoneId: "Asia/Qyzylorda",
  });
  const page = await context.newPage(),
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:5182");
  const nav = (name) =>
    page.locator(`[data-page="${name}"]:visible`).first().click();
  const persisted = () =>
    page.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open("life-os-preview", 1);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      try {
        return await new Promise((resolve, reject) => {
          const r = db
            .transaction("documents")
            .objectStore("documents")
            .get("workspace");
          r.onsuccess = () => resolve(r.result);
          r.onerror = () => reject(r.error);
        });
      } finally {
        db.close();
      }
    });
  await page.locator(".tutorial-card").waitFor();
  // Rows are first drawn while the page is hidden; the schedule must still open
  // on the hours named in its caption.
  const schedule = await page.evaluate(() => {
    const view = document.querySelector("#timeline-window"),
      row = view.querySelector(".hour").offsetHeight;
    return {
      shown: view.scrollTop / row - 24,
      expected: Number(document.querySelector("#window-range").value),
    };
  });
  assert.ok(
    Math.abs(schedule.shown - schedule.expected) < 0.1,
    "schedule opens at " + JSON.stringify(schedule),
  );
  // A first start offers the tutorial; skipping it opens the app.
  await page.locator(".tutorial-card .button:not(.button-primary)").click();
  await nav("thoughts");
  await page
    .locator("#thought-feed-capture")
    .fill(
      "Проверка сохранения / Persistence check\n- Первый пункт\n- Second item",
    );
  await page.locator("#thought-capture-topic").fill("Аудит");
  await page.locator('[data-thought-action="capture"]').click();
  await page.locator(".thought-feed-note").first().waitFor();
  await nav("life");
  await page.locator('[data-life-tab="finances"]:visible').click();
  await page.locator(".finance-manage-accounts").click();
  await page.locator("#account-name").fill("Тестовый счёт");
  await page.locator("#account-currency").fill("KZT");
  await page.locator('#finance-accounts-dialog button[type="submit"]').click();
  if (await page.locator("#finance-accounts-dialog").isVisible())
    await page.locator("#finance-accounts-dialog .close").click();
  for (const [label, amount, note] of [
    ["Доход", "5000", "Тестовый доход"],
    ["Расход", "125", "Тестовый расход"],
  ]) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await page.locator("#finance-amount").fill(amount);
    await page
      .locator(".finance-payment-option")
      .filter({ hasText: "Тестовый счёт" })
      .click();
    await page.locator("#finance-note").fill(note);
    await page.locator('#finance-dialog-form button[type="submit"]').click();
    await page.locator("#finance-dialog").waitFor({ state: "hidden" });
  }
  let saved;
  for (let i = 0; i < 40; i++) {
    saved = await persisted();
    if (saved?.data?.financeLogs?.length === 2) break;
    await page.waitForTimeout(100);
  }
  assert.equal(saved.data.financeLogs.length, 2);
  assert.equal(saved.data.thoughts[0].topic, "Аудит");
  assert.equal(
    saved.data.financeLogs.find((x) => x.type === "income").category,
    "Зарплата",
  );
  assert.equal(
    saved.data.financeLogs.find((x) => x.type === "expense").category,
    "Еда",
  );
  await page.reload();
  await nav("life");
  await page.locator('[data-life-tab="finances"]:visible').click();
  assert.equal(await page.locator(".finance-journal-entry").count(), 2);
  assert.match(
    await page.locator(".finance-journal-balance").innerText(),
    /4\s*875/,
  );
  // Offline interaction uses the real browser adapter. No native service stubs.
  await context.setOffline(true);
  await nav("thoughts");
  assert.equal(await page.locator(".thought-feed-note").count(), 1);
  await page.locator("#thought-feed-capture").fill("Офлайн / Offline");
  await page.locator('[data-thought-action="capture"]').click();
  for (let i = 0; i < 40; i++) {
    if ((await persisted()).data.thoughts.length === 2) break;
    await page.waitForTimeout(100);
  }
  assert.equal((await persisted()).data.thoughts.length, 2);
  await context.setOffline(false);
  await page.reload();
  await nav("thoughts");
  assert.equal(await page.locator(".thought-feed-note").count(), 2);
  await page.screenshot({ path: out + "/production-thoughts.png" });
  await nav("life");
  await page.locator('[data-life-tab="finances"]:visible').click();
  await page.screenshot({ path: out + "/production-finance.png" });
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/production-storage-check.json",
    JSON.stringify(
      {
        passed: true,
        errors,
        scope:
          "Built application with real IndexedDB adapter; empty first start, thought/topic, account, income/expense, balance, reload and offline creation. Not native SQLite or Android.",
      },
      null,
      2,
    ),
  );
  console.log("Production build + real IndexedDB create/reload/offline PASS");
} finally {
  await browser.close();
}

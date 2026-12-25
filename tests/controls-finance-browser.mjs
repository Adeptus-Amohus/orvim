import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/controls-finance";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const nav = (name) =>
  page.locator(`[data-page="${name}"]:visible`).first().click();
const life = async (name) => {
  await nav("life");
  await page.locator(`[data-life-tab="${name}"]:visible`).first().click();
};
const css = (node, key) => node.evaluate((e, k) => getComputedStyle(e)[k], key);
try {
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      day = window.testDay;
    d.data.appearance = "light";
    d.data.archiveCategories = ["Книги", "Идеи"];
    d.data.archiveItems = [
      {
        id: 901,
        name: "Тестовая книга",
        category: "Книги",
        kind: "book",
        date: day,
        rating: null,
        review: "",
      },
    ];
    d.data.uiPreferences.financeLedgerVersion = 1;
    d.data.uiPreferences.financeAccounts = [
      {
        key: "cash",
        name: "Наличные",
        currency: "KZT",
        from: day,
        opening: 10000,
      },
      { key: "usd", name: "Доллары", currency: "USD", from: day, opening: 100 },
    ];
    d.data.financeCurrency = "KZT";
    d.data.financeCategories = [
      { name: "Еда", color: "#4080a0" },
      { name: "Зарплата", color: "#408040" },
    ];
    d.data.financeLogs = [
      {
        id: 902,
        date: day,
        type: "expense",
        amount: 1200,
        currency: "KZT",
        category: "Еда",
        note: "Обед",
        accountKey: "cash",
        postedAt: 1,
      },
      {
        id: 903,
        date: day,
        type: "income",
        amount: 3000,
        currency: "KZT",
        category: "Зарплата",
        note: "Выплата",
        accountKey: "cash",
        postedAt: 2,
      },
    ];
    d.data.events = [
      {
        id: 904,
        title: "Изменить длительность",
        date: day,
        start: "10:00",
        end: "11:00",
        done: false,
      },
    ];
    window.testRuntime.applyRemote(d);
  });
  await nav("archive");
  assert.equal(await page.locator(".collection-menu").isVisible(), false);
  await page.locator("#db-collection-toggle").click();
  assert.equal(
    await page
      .locator('.archive-category [data-lucide="chevron-right"]')
      .count(),
    0,
  );
  assert.ok(await page.locator(".archive-category small").count());
  await page.screenshot({ path: out + "/collections.png" });
  await page.locator(".archive-category:visible").first().click();
  await page.locator("#archive-category-title").click();
  assert.ok(await page.locator("#archive-category-dialog").isVisible());
  assert.ok(await page.locator(".collection-delete-from-editor").isVisible());
  await page.locator("#archive-category-dialog .close").click();
  await page.locator("#archive-category-title").focus();
  await page.keyboard.press("Enter");
  assert.ok(await page.locator("#archive-category-dialog").isVisible());
  const oldCollection = await page
    .locator("#archive-category-name")
    .inputValue();
  await page.locator("#archive-category-name").fill("Проверенная коллекция");
  await page.locator('#archive-category-form button[type="submit"]').click();
  assert.ok(
    await page.evaluate(() =>
      window.testRuntime
        .snapshot()
        .data.archiveCategories.includes("Проверенная коллекция"),
    ),
  );
  await page.locator("#archive-category-title").click();
  await page.locator(".collection-delete-from-editor").click();
  assert.ok(await page.locator("#collection-delete-dialog").isVisible());
  await page
    .locator("#collection-delete-dialog")
    .getByRole("button", { name: "Удалить", exact: true })
    .click();
  assert.equal(
    await page.evaluate(() =>
      window.testRuntime
        .snapshot()
        .data.archiveCategories.includes("Проверенная коллекция"),
    ),
    false,
  );
  await page
    .locator(".global-notice")
    .getByRole("button", { name: "Отменить", exact: true })
    .click();
  assert.ok(
    await page.evaluate(() =>
      window.testRuntime
        .snapshot()
        .data.archiveCategories.includes("Проверенная коллекция"),
    ),
  );
  const renamedItem = await page.evaluate(() =>
    window.testRuntime.snapshot().data.archiveItems.find((x) => x.id === 901),
  );
  assert.ok(renamedItem);
  if (oldCollection === "Книги")
    assert.equal(renamedItem.category, "Проверенная коллекция");
  await nav("thoughts");
  const topic = await page.locator("#thought-capture-topic").boundingBox();
  const input = await page
    .locator("#thought-feed-capture")
    .locator("..")
    .boundingBox();
  assert.ok(
    Math.abs(topic.x - input.x) < 3,
    "Topic aligns with thought field left edge",
  );
  await page.screenshot({ path: out + "/thoughts.png" });
  await life("sleep");
  const rating = page.locator(".sleep-moon-rating .rating-slider");
  await rating.click();
  assert.equal(await css(rating, "cursor"), "pointer");
  assert.equal(await css(rating, "outlineStyle"), "none");
  await page.keyboard.press("ArrowLeft");
  assert.equal(await css(rating, "outlineStyle"), "solid");
  await rating.click();
  assert.equal(await css(rating, "outlineStyle"), "none");
  await page.screenshot({ path: out + "/sleep.png" });
  await nav("home");
  await page.evaluate(() => {
    document.querySelector("#day-toggle").click();
  });
  const resize = page.locator(".event-resize").first();
  await resize.scrollIntoViewIfNeeded();
  const r = await resize.boundingBox();
  assert.ok(r.height >= 20);
  // Grab near the top of the expanded hit zone, away from the old seven-pixel edge.
  await page.mouse.move(r.x + r.width / 2, r.y + 3);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width / 2, r.y + 39, { steps: 8 });
  await page.mouse.up();
  await page.waitForFunction(
    () =>
      window.testRuntime.snapshot().data.events.find((x) => x.id === 904)
        .end !== "11:00",
  );
  await life("finances");
  const logs = await page.evaluate(() =>
    JSON.stringify(window.testRuntime.snapshot().data.financeLogs),
  );
  assert.equal(await page.locator("#finance-options").isVisible(), false);
  assert.equal(await page.locator(".finance-advanced").isVisible(), false);
  assert.equal(await page.locator(".finance-journal-categories").count(), 0);
  assert.equal(
    await page.locator(".finance-journal-actions").innerText(),
    "Расход\nДоход",
  );
  assert.match(
    await page.locator(".finance-repeat-amount").first().innerText(),
    /^\d/,
  );
  assert.equal(
    await css(
      page.locator('[data-type="expense"].finance-journal-amount'),
      "color",
    ),
    "rgb(181, 47, 59)",
  );
  assert.equal(
    await css(
      page.locator('[data-type="income"].finance-journal-amount'),
      "color",
    ),
    "rgb(22, 115, 77)",
  );
  await page.screenshot({ path: out + "/finances-light.png" });
  // Accounts stay out of the way until they are asked for.
  assert.ok(await page.locator(".finance-accounts-panel").isHidden());
  await page.locator(".finance-accounts-toggle").click();
  await page.locator(".finance-manage-accounts").click();
  assert.ok(await page.locator("#account-name").isVisible());
  await page.locator("#finance-accounts-dialog .close").click();
  assert.ok(
    await page
      .locator(".finance-manage-accounts")
      .evaluate((e) => e === document.activeElement),
  );
  await page.locator(".finance-transaction-search").fill("Обед");
  await page.locator(".finance-category-filter summary").click();
  await page.locator("#finance-journal-category").selectOption("Зарплата");
  assert.equal(await page.locator(".finance-journal-entry").count(), 0);
  await page.locator(".finance-transaction-search").fill("");
  assert.equal(await page.locator(".finance-journal-entry").count(), 1);
  await page.locator(".finance-category-filter summary").click();
  await page.locator("#finance-journal-category").selectOption("");
  await page
    .getByRole("button", { name: "Другой период", exact: true })
    .click();
  await page.locator("#finance-journal-from").fill("2099-01-01");
  await page.locator("#finance-journal-from").dispatchEvent("change");
  assert.ok(await page.locator(".finance-journal > .error").isVisible());
  assert.equal(await page.locator(".finance-journal-entry").count(), 0);
  await page
    .locator("#finance-journal-from")
    .fill(await page.evaluate(() => window.testDay));
  await page.locator("#finance-journal-from").dispatchEvent("change");
  assert.equal(await page.locator(".finance-journal-entry").count(), 2);
  await page.locator(".finance-journal-currency").selectOption("USD");
  assert.ok(
    (
      await page
        .locator(".finance-journal .finance-account-card")
        .filter({ hasText: "Доллары" })
        .innerText()
    ).includes("Доллары"),
  );
  await page.locator(".finance-journal-currency").selectOption("KZT");
  assert.equal(
    await page.evaluate(() =>
      JSON.stringify(window.testRuntime.snapshot().data.financeLogs),
    ),
    logs,
  );
  await page.getByRole("button", { name: "Расход", exact: true }).click();
  const checkbox = page.locator('#finance-dialog input[type="checkbox"]');
  const checkRect = await checkbox.boundingBox();
  assert.equal(checkRect.width, 18);
  assert.equal(checkRect.height, 18);
  await checkbox.check();
  assert.ok(await checkbox.isChecked());
  await page.screenshot({ path: out + "/finance-dialog.png" });
  await page.locator("#finance-dialog .close").click();
  await page.getByRole("button", { name: "Не сохранять" }).click();
  await page.evaluate(() => {
    const d = window.testRuntime.snapshot();
    d.data.appearance = "dark";
    window.testRuntime.applyRemote(d);
  });
  await life("finances");
  assert.equal(
    await css(
      page.locator('[data-type="expense"].finance-journal-amount'),
      "color",
    ),
    "rgb(255, 148, 157)",
  );
  assert.equal(
    await css(
      page.locator('[data-type="income"].finance-journal-amount'),
      "color",
    ),
    "rgb(114, 215, 172)",
  );
  await page.screenshot({ path: out + "/finances-dark.png" });
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await life("food");
    const bottle = page.locator(".water-bottle:visible").first();
    const cap = await bottle.locator(".bottle-cap").boundingBox(),
      neck = await bottle.locator(".bottle-neck").boundingBox(),
      body = await bottle.boundingBox();
    assert.ok(Math.abs(cap.x + cap.width / 2 - body.x - body.width / 2) <= 1);
    assert.ok(Math.abs(neck.x + neck.width / 2 - body.x - body.width / 2) <= 1);
    await life("finances");
    assert.ok(await page.locator(".finance-manage-accounts").isVisible());
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.screenshot({ path: out + `/finances-${width}.png` });
  }
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const phone = await mobile.newPage();
  await phone.goto("http://127.0.0.1:5180/tests/browser-harness.html?mobile=1");
  await phone.waitForFunction(() => !!window.testRuntime);
  await phone.locator('[data-page="life"]:visible').first().click();
  await phone.locator('[data-life-tab="food"]:visible').first().click();
  assert.ok(await phone.evaluate(() => matchMedia("(pointer:coarse)").matches));
  const bottle = phone.locator("#water-bottle"),
    cap = await bottle.locator(".bottle-cap").boundingBox(),
    body = await bottle.boundingBox();
  assert.ok(Math.abs(cap.x + cap.width / 2 - body.x - body.width / 2) <= 1);
  await phone.screenshot({ path: out + "/water-touch-390.png" });
  await mobile.close();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/controls-finance-check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium, synthetic data and mocked native services: collection edit, focus modalities, topic alignment, real pointer resize, account access/currencies, category and date filters, unchanged ledger, semantic colors, checkbox and responsive layout. Not native Android or WebView2.",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

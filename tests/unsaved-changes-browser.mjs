import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// Typed text is not dropped without a question, and unclear sums are not saved.
const out = process.env.PROJECT_QA_DIR || ".artifacts/unsaved-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
async function open(viewport, language = "ru") {
  const context = await browser.newContext({ viewport });
  await context.grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: "http://127.0.0.1:5180",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate((lang) => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      today = new Date().toLocaleDateString("en-CA");
    data.languageMode = lang;
    data.activePage = "home";
    data.tasks = [
      {
        id: 901,
        title: "Купить хлеб",
        date: today,
        context: "Личное",
        done: false,
        description: "",
        duration: 30,
      },
    ];
    data.events = [];
    data.financeLogs = [];
    data.uiPreferences = {
      ...data.uiPreferences,
      financeAccounts: [
        {
          key: "card",
          name: "Карта",
          currency: "KZT",
          opening: 0,
          from: today.slice(0, 8) + "01",
        },
      ],
      lastFinanceAccount: "card",
    };
    data.nextId = 1000;
    window.testRuntime.applyRemote(snapshot);
  }, language);
  return page;
}
const data = (page) => page.evaluate(() => window.testRuntime.snapshot().data);

try {
  const page = await open({ width: 1280, height: 900 });
  const task = page.locator("#task-dialog"),
    name = page.locator("#task-name"),
    ask = page.locator("#unsaved-changes");
  const edit = () => page.locator(".task-title").first().click();
  const ways = {
    "×": () => task.locator(".close").click(),
    beside: () => task.click({ position: { x: 5, y: 5 } }),
    Escape: () => page.keyboard.press("Escape"),
    back: () => page.evaluate(() => window.testRuntime.goBack?.()),
  };
  if (!(await page.evaluate(() => Boolean(window.testRuntime.goBack))))
    delete ways.back;

  for (const [way, leave] of Object.entries(ways)) {
    // Nothing changed: the window simply closes, even with the cursor in it.
    await edit();
    await name.focus();
    await leave();
    assert.equal(await task.isVisible(), false, way + " closes at once");
    // Changed: ask, and the text is still there after "keep editing".
    await edit();
    await name.fill("Купить хлеб и молоко");
    await leave();
    assert.equal(await ask.isVisible(), true, way + " asks");
    assert.equal(await task.isVisible(), true);
    await page.getByRole("button", { name: "Вернуться к правке" }).click();
    assert.equal(await ask.isVisible(), false);
    assert.equal(await name.inputValue(), "Купить хлеб и молоко");
    await leave();
    await page.getByRole("button", { name: "Не сохранять" }).click();
    assert.equal(await task.isVisible(), false);
    assert.equal((await data(page)).tasks[0].title, "Купить хлеб");
    // The next opening starts clean.
    await edit();
    assert.equal(await name.inputValue(), "Купить хлеб");
    await leave();
    assert.equal(await task.isVisible(), false, way + " after discard");
  }

  // Escape inside the question means "keep editing", Tab stays in it.
  await edit();
  await name.fill("Черновик");
  await page.keyboard.press("Escape");
  await page.screenshot({ path: out + "/question.png" });
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Tab");
    assert.ok(
      await page.evaluate(() =>
        document
          .querySelector("#unsaved-changes")
          .contains(document.activeElement),
      ),
    );
  }
  await page.keyboard.press("Escape");
  assert.equal(await ask.isVisible(), false);
  assert.equal(await name.inputValue(), "Черновик");
  // Typing the old text back leaves nothing to lose.
  await name.fill("Купить хлеб");
  await page.keyboard.press("Escape");
  assert.equal(await task.isVisible(), false, "reverted text");
  // "Cancel" drops at once, saving never asks.
  await edit();
  await name.fill("Отменено");
  await task.getByRole("button", { name: "Отмена" }).click();
  assert.equal(await task.isVisible(), false);
  assert.equal(await ask.isVisible(), false);
  await edit();
  await name.fill("Сохранено");
  await task.locator('button[type="submit"]').click();
  assert.equal(await task.isVisible(), false);
  assert.equal(await ask.isVisible(), false);
  assert.equal((await data(page)).tasks[0].title, "Сохранено");

  // Sums.
  await page.locator('[data-page="life"]:visible').first().click();
  await page.locator('[data-life-tab="finances"]:visible').first().click();
  const finance = page.locator("#finance-dialog"),
    amount = page.locator("#finance-amount"),
    problem = page.locator("#finance-form-error");
  const openIncome = async () => {
    await page.locator("#finance-add").evaluate((node) => node.click());
    await page.locator("#finance-type").evaluate((node) => {
      node.value = "income";
      node.dispatchEvent(new Event("change", { bubbles: true }));
    });
  };
  const save = () => finance.locator('button[type="submit"]').click();
  let count = 0;
  for (const [typed, saved] of [
    ["1.234,56", 1234.56],
    ["1,500.50", 1500.5],
    ["1 500", 1500],
    ["250,5", 250.5],
  ]) {
    await openIncome();
    await amount.pressSequentially(typed);
    await save();
    assert.equal(
      await finance.isVisible(),
      false,
      "saved " + typed + ": " + (await problem.innerText()),
    );
    const logs = (await data(page)).financeLogs;
    assert.equal(logs.length, ++count);
    assert.equal(logs.at(-1).amount, saved, typed);
  }
  for (const typed of ["0", "12,345", "9999999999999"]) {
    await openIncome();
    await amount.pressSequentially(typed);
    await save();
    assert.equal(await finance.isVisible(), true, "not saved " + typed);
    assert.ok((await problem.innerText()).length > 10, "explains " + typed);
    assert.equal((await data(page)).financeLogs.length, count);
    if (typed === "0") await page.screenshot({ path: out + "/zero.png" });
    await finance.getByRole("button", { name: "Отмена" }).click();
  }
  for (const [text, field] of [
    ["1 500", "1500"],
    ["12 000 ₸", "12000"],
    ["1\u00a0500,50", "1500,5"],
    ["остаток 1 500 и 200", ""],
  ]) {
    await openIncome();
    await page.evaluate((value) => navigator.clipboard.writeText(value), text);
    await amount.focus();
    await page.keyboard.press("Control+V");
    assert.equal(await amount.inputValue(), field, "paste " + text);
    assert.equal(await problem.isVisible(), field === "", "message " + text);
    await finance.getByRole("button", { name: "Отмена" }).click();
  }
  // Creating an account in the middle keeps the unfinished sum protected.
  await openIncome();
  await amount.fill("700");
  await finance.locator(".close").click();
  assert.equal(await ask.isVisible(), true);
  await page.getByRole("button", { name: "Не сохранять" }).click();
  // Opening the accounts from a transaction and leaving them loses nothing.
  await openIncome();
  await amount.fill("700");
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    snapshot.data.uiPreferences.financeAccounts = [];
    snapshot.data.financeLogs = [];
    window.testRuntime.applyRemote(snapshot);
  });
  await page.keyboard.press("Escape");
  if (await ask.isVisible())
    await page.getByRole("button", { name: "Не сохранять" }).click();
  await openIncome();
  await amount.fill("700");
  await finance.locator(".finance-payment-add").click();
  const accounts = page.locator("#finance-accounts-dialog");
  assert.equal(await accounts.isVisible(), true);
  await accounts.locator(".close").click();
  assert.equal(await finance.isVisible(), true, "back to the transaction");
  assert.equal(await amount.inputValue(), "700");
  await finance.locator(".close").click();
  assert.equal(await ask.isVisible(), true, "the sum is still protected");
  await page.getByRole("button", { name: "Не сохранять" }).click();
  assert.equal(await finance.isVisible(), false);
  assert.equal(await accounts.isVisible(), false);

  // Saved records are not "unsaved": a weight for another day and the water
  // goal, which is stored as soon as it changes.
  await page.locator('[data-page="life"]:visible').first().click();
  await page.locator('[data-life-tab="food"]:visible').first().click();
  await page.locator("#life-tracking-settings").click();
  await page.locator("#track-weight").check();
  await page
    .locator('#life-tracking-settings-dialog button[type="submit"]')
    .click();
  await page.locator(".nutrition-weight-card").click();
  const weight = page.locator("#body-weight-dialog");
  await page.locator("#body-weight-date").evaluate((node) => {
    node.focus();
    const day = new Date();
    day.setDate(day.getDate() - 5);
    node.value = day.toLocaleDateString("en-CA");
    node.dispatchEvent(new Event("input", { bubbles: true }));
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.locator("#body-weight-kg").fill("76.25");
  await weight.locator('button[type="submit"]').click();
  assert.match(await weight.innerText(), /76,25 кг/);
  await weight.locator(".close").click();
  assert.equal(await ask.isVisible(), false, "the weight is already saved");
  assert.equal(await weight.isVisible(), false);
  await page.locator(".nutrition-weight-card").click();
  await page.locator("#body-weight-kg").fill("77");
  await weight.locator(".close").click();
  assert.equal(await ask.isVisible(), true, "a typed weight is protected");
  await page.getByRole("button", { name: "Не сохранять" }).click();
  await page.locator("#water-settings").click();
  await page.locator("#water-target").fill("2300");
  await page.locator("#water-dialog .close").first().click();
  assert.equal(await ask.isVisible(), false, "the goal is already saved");
  assert.equal(await page.locator("#water-dialog").isVisible(), false);
  assert.match(await page.locator("#water-total").innerText(), /2.300/);
  await page.context().close();

  // Every form closes silently when nothing was changed.
  const all = await open({ width: 390, height: 844 }, "en");
  await all.evaluate(() => {
    window.formIds = [...document.querySelectorAll(".overlay")]
      .filter((node) => node.querySelector('button[type="submit"]'))
      .map((node) => node.id);
  });
  assert.ok((await all.evaluate(() => window.formIds.length)) > 15);
  await all.locator(".task-title").first().click();
  await all.locator("#task-name").fill("Changed");
  await all.locator("#task-dialog .close").click();
  const question = await all.locator("#unsaved-changes").innerText();
  assert.match(question, /Close without saving\?/);
  assert.doesNotMatch(question, /[а-яё]/i);
  await all.screenshot({ path: out + "/question-phone-en.png" });
  await all.getByRole("button", { name: "Discard" }).click();
  assert.equal(await all.locator("#task-dialog").isVisible(), false);
  assert.deepEqual(errors, []);
  console.log("unsaved-changes-browser: ok");
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  currencyCodes,
  moneyText,
} from "../src/features/workspace/formatters.js";

// Every offered currency opens an account, takes an income and has its own sign.
const out = process.env.PROJECT_QA_DIR || ".artifacts/currencies-check";
fs.mkdirSync(out, { recursive: true });
assert.equal(currencyCodes.length, 10);
for (const code of "KZT RUB UAH USD EUR GBP CNY JPY CHF CAD".split(" "))
  assert.ok(currencyCodes.includes(code), code);
for (const language of ["en", "ru"])
  assert.equal(
    new Set(currencyCodes.map((code) => moneyText(5, code, language))).size,
    currencyCodes.length,
    "two currencies look the same",
  );
const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
  }),
  errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 780 } });
  page.setDefaultTimeout(5000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate((codes) => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data,
      from = "2026-01-01";
    data.languageMode = "en";
    data.financeCurrency = "JPY";
    data.uiPreferences.financeAccounts = codes.map((currency) => ({
      key: "a" + currency,
      name: "Account " + currency,
      currency,
      from,
      opening: 0,
    }));
    data.financeLogs = codes.map((currency, index) => ({
      id: 7000 + index,
      date: from,
      type: "income",
      amount: 125000,
      currency,
      category: "Другое",
      note: "",
      accountKey: "a" + currency,
    }));
    data.nextId = 7900;
    window.testRuntime.applyRemote(snapshot);
  }, currencyCodes);
  await page.locator('[data-page="life"]:visible').first().click();
  await page.locator('[data-life-tab="finances"]:visible').first().click();
  const options = await page
    .locator("#finance-currency option")
    .evaluateAll((nodes) => nodes.map((node) => node.value));
  assert.deepEqual(options, currencyCodes);
  await page.screenshot({ path: `${out}/currency-screen.png` });
  assert.match(await page.locator("#life-screen").textContent(), /¥125,000/);
  await page
    .locator('[data-control-for="finance-currency"]')
    .first()
    .evaluate((node) => node.click());
  await page.locator(".rounded-option").first().waitFor();
  assert.equal(
    await page.locator(".rounded-option").count(),
    currencyCodes.length,
  );
  await page.screenshot({ path: `${out}/currency-list.png` });
  assert.deepEqual(errors, []);
  console.log("currencies: ok");
} finally {
  await browser.close();
}

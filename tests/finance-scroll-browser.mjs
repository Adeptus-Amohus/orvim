import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
const out = process.env.PROJECT_QA_DIR || ".artifacts/finance-scroll";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
const p = await browser.newPage({ viewport: { width: 1440, height: 1000 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
const finance = async () => {
  await p.locator('[data-page="life"]:visible').first().click();
  await p.locator('[data-life-tab="finances"]:visible').click();
};
const snap = () => p.evaluate(() => window.testRuntime.snapshot());
try {
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      day = window.testDay;
    d.data.appearance = "light";
    d.data.financeCurrency = "KZT";
    d.data.uiPreferences.financeLedgerVersion = 1;
    d.data.uiPreferences.financeAccounts = [
      { key: "cash", name: "Наличные", currency: "KZT", from: day, opening: 0 },
    ];
    d.data.financeCategories = [
      { name: "Еда", color: "#4080a0" },
      { name: "Зарплата", color: "#408040" },
      { name: "Бонус", color: "#8060a0", type: "income" },
    ];
    d.data.financeLogs = Array.from({ length: 501 }, (_, i) => ({
      id: 90000 + i,
      date: day,
      type: i === 0 || i === 500 ? "income" : "expense",
      amount: i === 0 ? 10000 : 1,
      currency: "KZT",
      category: i === 0 ? "Зарплата" : "Еда",
      note: i === 500 ? "Старая запись" : `Операция ${i % 3}`,
      accountKey: "cash",
      postedAt: i + 1,
    }));
    window.allFinance = structuredClone(d);
    d.data.financeLogs = d.data.financeLogs.slice(0, 3);
    window.testRuntime.applyRemote(d);
  });
  await finance();
  const history = p.locator(".finance-journal-history");
  const before = await p.locator(".finance-panel").boundingBox(),
    header = await p.locator(".header").boundingBox(),
    font = await p
      .locator(".finance-journal-balance")
      .evaluate((e) => getComputedStyle(e).fontSize);
  await p.evaluate(() => window.testRuntime.applyRemote(window.allFinance));
  await finance();
  const after = await p.locator(".finance-panel").boundingBox();
  assert.ok(
    Math.abs(before.height - after.height) < 2,
    "History length does not resize the finance panel",
  );
  assert.equal(
    await p
      .locator(".finance-journal-balance")
      .evaluate((e) => getComputedStyle(e).fontSize),
    font,
  );
  assert.deepEqual(await p.locator(".header").boundingBox(), header);
  assert.equal(await p.locator(".finance-journal-entry").count(), 200);
  assert.ok(
    await history.evaluate(
      (e) =>
        e.scrollHeight > e.clientHeight &&
        getComputedStyle(e).overflowY === "auto",
    ),
  );
  const listBox = await history.boundingBox();
  await p.mouse.move(listBox.x + 70, listBox.y + 90);
  await p.mouse.wheel(0, 400);
  await p.waitForTimeout(150);
  assert.ok(
    await history.evaluate((e) => e.scrollTop > 0),
    "Wheel scrolls the history itself",
  );
  for (const count of [400, 501]) {
    await history.evaluate((e) => {
      e.scrollTop = e.scrollHeight;
      e.dispatchEvent(new Event("scroll"));
    });
    await p.waitForFunction(
      (n) => document.querySelectorAll(".finance-journal-entry").length >= n,
      count,
    );
  }
  await history.focus();
  await p.keyboard.press("Home");
  const rowsBefore = (await snap()).data.financeLogs;
  for (const width of [390, 768, 1440]) {
    await p.setViewportSize({ width, height: 1000 });
    for (const zoom of [1, 1.25]) {
      await p.evaluate(
        (z) => (document.documentElement.style.zoom = String(z)),
        zoom,
      );
      const box = await history.boundingBox();
      assert.ok(box.height < 650 && box.height > 200);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    await p.evaluate(() => (document.documentElement.style.zoom = "1"));
  }
  await p.setViewportSize({ width: 1440, height: 1000 });
  await p.locator(".finance-transaction-search").fill("Старая запись");
  assert.equal(await p.locator(".finance-journal-entry").count(), 1);
  await p.locator(".finance-journal-entry").click();
  assert.equal(await p.locator("#finance-category").inputValue(), "Еда");
  assert.match(
    await p.locator(".finance-category-field").innerText(),
    /старой записи/,
  );
  await p.locator(".finance-category-trigger").click();
  await p.getByRole("option", { name: "Зарплата", exact: true }).click();
  assert.equal(
    await p.locator(".finance-category-field .aux-note").isVisible(),
    false,
    "Legacy-category explanation disappears after choosing a valid replacement",
  );
  await p.locator("#finance-dialog .close").click();
  await p.locator(".finance-transaction-search").fill("");
  await p.getByRole("button", { name: "Доход", exact: true }).click();
  assert.equal(await p.locator("#finance-category").inputValue(), "Зарплата");
  await p.locator(".finance-category-trigger").click();
  assert.equal(
    await p.getByRole("option", { name: "Еда", exact: true }).count(),
    0,
  );
  assert.ok(
    await p.getByRole("option", { name: "Зарплата", exact: true }).count(),
  );
  await p.getByRole("option", { name: "Бонус", exact: true }).click();
  await p.locator("#finance-type").selectOption("expense");
  assert.equal(await p.locator("#finance-category").inputValue(), "Еда");
  await p.locator(".finance-category-trigger").click();
  assert.equal(
    await p.getByRole("option", { name: "Зарплата", exact: true }).count(),
    0,
  );
  assert.equal(
    await p.getByRole("option", { name: "Бонус", exact: true }).count(),
    0,
  );
  await p.getByRole("option", { name: "Еда", exact: true }).click();
  await p.locator("#finance-type").selectOption("income");
  await p
    .locator(".finance-payment-option")
    .filter({ hasText: "Наличные" })
    .click();
  await p.locator("#finance-amount").fill("15");
  await p.locator(".finance-custom-category").click();
  assert.equal(
    await p.locator("#finance-category-type").inputValue(),
    "income",
  );
  await p.locator("#finance-category-name").fill("Премия");
  await p.locator('#finance-categories-dialog button[type="submit"]').click();
  assert.equal(await p.locator("#finance-amount").inputValue(), "15");
  assert.equal(await p.locator("#finance-category").inputValue(), "Премия");
  await p.locator("#finance-note").fill("Проверка дохода");
  await p.locator('#finance-dialog-form button[type="submit"]').click();
  let d = await snap();
  assert.equal(
    d.data.financeCategories.find((x) => x.name === "Премия").type,
    "income",
  );
  assert.equal(
    d.data.financeLogs.find((x) => x.note === "Проверка дохода").category,
    "Премия",
  );
  assert.deepEqual(
    d.data.financeLogs.filter((x) => x.id <= 90500),
    rowsBefore,
    "Existing categories and amounts are not rewritten",
  );
  await p.reload();
  await p.waitForFunction(() => !!window.testRuntime);
  await finance();
  await p.getByRole("button", { name: "Расход", exact: true }).click();
  await p.locator(".finance-category-trigger").click();
  assert.equal(
    await p.getByRole("option", { name: "Премия", exact: true }).count(),
    0,
  );
  await p.locator("#finance-dialog .close").click();
  await p.evaluate(() => {
    window.testServices.saveFile = async (name, mime, content) => {
      window.categoryBackup = content;
      return true;
    };
    document.querySelector("#backup-download").click();
  });
  await p.waitForFunction(() => !!window.categoryBackup);
  const backup = await p.evaluate(() => JSON.parse(window.categoryBackup));
  assert.equal(
    backup.data.financeCategories.find((x) => x.name === "Премия").type,
    "income",
  );
  await p.locator("#backup-file").setInputFiles({
    name: "categories.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await p.waitForFunction(
    () => !document.querySelector("#backup-preview").hidden,
  );
  await p.locator("#backup-preview .button-primary").evaluate((e) => e.click());
  await p.waitForFunction(
    () => document.querySelector("#backup-preview").hidden,
  );
  assert.deepEqual((await snap()).data.financeLogs, backup.data.financeLogs);
  assert.equal(
    (await snap()).data.financeCategories.find((x) => x.name === "Премия").type,
    "income",
  );
  const invalid = structuredClone(backup);
  invalid.data.financeCategories.find((x) => x.name === "Премия").type =
    "invalid";
  const preserved = await snap();
  await p.locator("#backup-file").setInputFiles({
    name: "invalid-category.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(invalid)),
  });
  await p.waitForFunction(() =>
    document
      .querySelector("#backup-status")
      .textContent.includes("Некорректные категории"),
  );
  assert.deepEqual((await snap()).data.financeLogs, preserved.data.financeLogs);
  assert.deepEqual(
    (await snap()).data.financeCategories,
    preserved.data.financeCategories,
  );
  for (const theme of ["light", "dark"]) {
    await p.evaluate((theme) => {
      const d = window.testRuntime.snapshot();
      d.data.appearance = theme;
      window.testRuntime.applyRemote(d);
    }, theme);
    await finance();
    await history.evaluate((e) => (e.scrollTop = 0));
    await p.screenshot({ path: out + `/finance-${theme}.png` });
  }
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const phone = await mobile.newPage();
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto("http://127.0.0.1:5180/tests/browser-harness.html?mobile=1");
  await phone.waitForFunction(() => !!window.testRuntime);
  await phone.evaluate((d) => window.testRuntime.applyRemote(d), await snap());
  await phone.locator('[data-page="life"]:visible').first().click();
  await phone.locator('[data-life-tab="finances"]:visible').click();
  const mobileHistory = phone.locator(".finance-journal-history");
  // The lower menu covers the edge of the screen: bring the list above it.
  await mobileHistory.evaluate((node) =>
    node.scrollIntoView({ block: "center" }),
  );
  const bounds = await mobileHistory.boundingBox(),
    cdp = await mobile.newCDPSession(phone);
  const start = {
      x: bounds.x + bounds.width / 2,
      y: bounds.y + bounds.height - 40,
    },
    end = { x: start.x, y: bounds.y + 40 };
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [start],
  });
  for (let i = 1; i <= 12; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: start.x, y: start.y + ((end.y - start.y) * i) / 12 }],
    });
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await phone.waitForFunction(
    () => document.querySelector(".finance-journal-history").scrollTop > 30,
  );
  await phone.screenshot({ path: out + "/finance-touch-390.png" });
  await mobile.close();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    out + "/finance-scroll-check.json",
    JSON.stringify(
      {
        passed: true,
        scope:
          "Chromium synthetic records: stable panel/font geometry for 3 vs 501 records, wheel scroll and lazy loading to final record, widths 390/768/1440 and zoom 100/125%, income/expense categories, type switching, custom income category save/reload/JSON roundtrip, old records preserved, light/dark. Native services mocked.",
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}

// The copies Orvim makes by itself can be reached and bring records back.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
let checks = 0;
const ok = (value, message) => {
  assert.ok(value, message);
  checks++;
};
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html?mobile=1");
  await page.waitForFunction(() => window.testRuntime && window.testServices);
  const thoughts = () =>
    page.evaluate(() => window.testRuntime.snapshot().data.thoughts.length);
  const before = await page.evaluate(async () => {
    const document = structuredClone(window.testRuntime.snapshot());
    if (!document.data.thoughts.length)
      document.data.thoughts.push({
        id: 990001,
        title: "Важное",
        body: "Не потерять",
        date: "2026-12-29",
        context: "Личное",
      });
    window.testRuntime.applyRemote(document);
    window.testCopies.push({
      name: "lifeos-before.json",
      at: "2026-12-29T10:00:00.000Z",
      bytes: 2048,
      document: structuredClone(document),
    });
    const count = document.data.thoughts.length;
    const emptied = structuredClone(window.testRuntime.snapshot());
    emptied.data.thoughts = [];
    window.testRuntime.applyRemote(emptied);
    return count;
  });
  ok(before > 0 && (await thoughts()) === 0, "everything is deleted");
  await page.evaluate(() => {
    document.querySelector("#open-own-backups").closest("details").open = true;
    document.querySelector("#open-own-backups").click();
  });
  const dialog = page.locator("#backup-manager-dialog:visible");
  await dialog.waitFor();
  ok(await dialog.locator(".backup-row").count(), "the copies are listed");
  await page.screenshot({ path: ".artifacts/own-backups.png" });
  await dialog
    .locator(".backup-row")
    .first()
    .getByRole("button", { name: "Восстановить" })
    .click();
  const confirm = page.locator("#backup-confirm-dialog:visible");
  await confirm.getByRole("button", { name: "Подтвердить" }).click();
  ok((await thoughts()) === 0, "nothing changes without the word");
  await confirm.locator("input").fill("Orvim");
  await confirm.getByRole("button", { name: "Подтвердить" }).click();
  await page.waitForFunction(
    (count) => window.testRuntime.snapshot().data.thoughts.length === count,
    before,
  );
  ok((await thoughts()) === before, "the records are back");
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => !!window.testRuntime);
  const backup = await page.evaluate(() => ({
    format: "life-os-backup",
    schemaVersion: 1,
    ...window.testRuntime.snapshot(),
  }));
  const first = structuredClone(backup),
    latest = structuredClone(backup);
  first.data.tasks = [];
  latest.data.tasks = [
    { id: 987654, title: "Latest chosen file", context: "Личное", done: false },
  ];
  // File reads can complete out of order (large first file, small second file).
  // Delay only the older read, keeping the real file parsing and validation.
  await page.evaluate(() => {
    const NativeReader = window.FileReader;
    window.FileReader = class {
      readAsText(file) {
        const reader = new NativeReader();
        reader.onload = () => {
          this.result = reader.result;
          setTimeout(
            () => this.onload?.(),
            file.name === "older.json" ? 250 : 0,
          );
        };
        reader.onerror = () => this.onerror?.();
        reader.readAsText(file);
      }
    };
  });
  const input = page.locator("#backup-file");
  const choose = (name, data) =>
    input.setInputFiles({
      name,
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await choose("older.json", first);
  await choose("latest.json", latest);
  await page.waitForTimeout(500);
  assert.match(
    await page.locator("#backup-preview").innerText(),
    /^1 задач/,
    "The preview must belong to the last selected file, even if an older read finishes later",
  );
  await page
    .locator("#backup-preview .button-primary")
    .evaluate((e) => e.click());
  await page.waitForFunction(
    () => document.querySelector("#backup-preview").hidden,
  );
  assert.equal(
    (await page.evaluate(() => window.testRuntime.snapshot())).data.tasks[0]
      .title,
    "Latest chosen file",
  );
  const preserved = await page.evaluate(() => window.testRuntime.snapshot());
  await choose("older.json", first);
  await choose("invalid.json", { invalid: true });
  await page.waitForTimeout(500);
  assert.equal(
    await page.locator("#backup-preview").getAttribute("hidden"),
    "",
    "An old successful read must not replace a newer invalid file error with a restore button",
  );
  assert.deepEqual(
    (await page.evaluate(() => window.testRuntime.snapshot())).data.tasks,
    preserved.data.tasks,
  );
  console.log(
    "Backup file race: latest selection wins; latest invalid file keeps data and preview hidden PASS",
  );
} finally {
  await browser.close();
}

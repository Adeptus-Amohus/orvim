import { chromium } from "playwright";
import assert from "node:assert/strict";

// A restored copy must look complete right away, without restarting the app.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => Boolean(window.testRuntime));
  const today = await p.evaluate(() => new Date().toLocaleDateString("en-CA"));
  const copy = await p.evaluate(() => {
    const day = (offset) => {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      return date.toLocaleDateString("en-CA");
    };
    const data = JSON.parse(JSON.stringify(window.testRuntime.snapshot().data));
    data.financeCategories = [];
    data.sleepLogs = [{ date: day(0), hours: 7.5, quality: 4, note: "" }];
    data.stepLogs = Array.from({ length: 40 }, (_, index) => ({
      date: day(-index),
      count: 3000 + index * 100,
    }));
    return {
      format: "life-os-backup",
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      data,
      covers: [],
    };
  });
  await p.locator(".settings-link").first().click();
  await p.locator("#settings-tab-data").click();
  await p
    .locator("#settings-panel-data > .settings-disclosure > summary")
    .first()
    .click();
  await p.locator("#backup-file").setInputFiles({
    name: "copy.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(copy)),
  });
  // The answer stands right under the row with the "Choose file" button.
  assert.equal(
    await p
      .locator(".backup-restore-preview")
      .evaluate((area) => area.previousElementSibling.textContent),
    "Восстановить данныеИз файла JSON — с паролем или безВыбрать файл",
  );
  await p.locator("#backup-preview .button-primary").click();
  await p.waitForFunction(() =>
    document
      .querySelector("#backup-status")
      .textContent.includes("восстановлены"),
  );
  // On a phone the picker returns to the same place: the question must be visible
  // there without scrolling, and so must the reason when the file is wrong.
  await p.setViewportSize({ width: 360, height: 752 });
  const inView = (selector) =>
    p.locator(selector).evaluate((node) => {
      const box = node.getBoundingClientRect(),
        dialog = node.closest(".dialog").getBoundingClientRect();
      return (
        box.height > 0 &&
        box.top >= dialog.top &&
        box.bottom <= Math.min(innerHeight, dialog.bottom)
      );
    });
  for (const [content, target] of [
    [JSON.stringify(copy), "#backup-preview .button-primary"],
    ["not a copy", "#backup-status"],
  ]) {
    await p
      .locator("#settings-dialog .dialog")
      .evaluate((dialog) => dialog.scrollTo(0, 0));
    await p.locator("#backup-file").setInputFiles({
      name: "copy.json",
      mimeType: "application/json",
      buffer: Buffer.from(content),
    });
    await p.waitForFunction(
      (ready) =>
        document.querySelector("#backup-preview").hidden === !ready &&
        !document
          .querySelector("#backup-status")
          .textContent.includes("восстановлены"),
      target.includes("button-primary"),
    );
    assert.ok(await inView(target), target);
    if (!target.includes("button-primary")) continue;
    // Next to the new question "Undo restore" would read as "Cancel".
    assert.ok(await p.locator("#backup-undo").isHidden());
    const kept = await p.evaluate(() =>
      JSON.stringify(window.testRuntime.snapshot().data.tasks),
    );
    await p.locator("#backup-preview .text-button").click();
    assert.ok(await p.locator("#backup-preview").isHidden());
    assert.ok(await p.locator("#backup-undo").isVisible());
    assert.equal(
      await p.evaluate(() =>
        JSON.stringify(window.testRuntime.snapshot().data.tasks),
      ),
      kept,
    );
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator("#settings-dialog .close").click();

  const colors = await p.evaluate(() =>
    Object.fromEntries(
      window.testRuntime
        .snapshot()
        .data.financeCategories.map((item) => [item.name, item.color]),
    ),
  );
  assert.equal(colors["Еда"], "#d8604e");
  assert.equal(colors["Зарплата"], "#379768");

  await p.locator('[data-page="life"]:visible').first().click();
  assert.equal(await p.locator("#life-sleep-summary").innerText(), "7,5 ч");
  await p.locator('[data-life-tab="training"]:visible').first().click();
  const lastVisible = () =>
    p.evaluate(() => {
      const view = document.querySelector(".training-step-day").parentElement;
      return [...view.children]
        .filter(
          (node) =>
            node.offsetLeft < view.scrollLeft + view.clientWidth - 1 &&
            node.offsetLeft + node.offsetWidth > view.scrollLeft + 1,
        )
        .at(-1)?.dataset.stepDay;
    });
  await p.waitForTimeout(300);
  assert.equal(await lastVisible(), today);
  // Resizing the window used to throw the chart weeks back.
  for (const width of [900, 390, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    await p.waitForTimeout(300);
    assert.equal(await lastVisible(), today, "steps at width " + width);
  }

  // The schedule must keep its hours when only the window height changes.
  await p.locator('[data-page="home"]:visible').first().click();
  const drift = () =>
    p.evaluate(() => {
      const view = document.querySelector("#timeline-window"),
        rowHeight = view.querySelector(".hour").offsetHeight,
        shown = view.scrollTop / rowHeight - 24;
      return Math.abs(
        shown - Number(document.querySelector("#window-range").value),
      );
    });
  for (const [width, height, hours] of [
    [1440, 900, 6],
    [1440, 640, 6],
    [1044, 1060, 7],
    [1080, 1860, 14],
    [1440, 900, 6],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(300);
    const rowHeight = await p.evaluate(
      () => document.querySelector("#timeline-window .hour").offsetHeight,
    );
    const viewHeight = await p.evaluate(
      () => document.querySelector("#timeline-window").clientHeight,
    );
    assert.ok(
      Math.abs(viewHeight - rowHeight * hours) <= 2,
      hours + " hours visible at " + width + "x" + height,
    );
    // The wheel moves the hours without repainting the rows.
    await p.locator("#timeline-window").hover();
    await p.mouse.wheel(0, 40);
    await p.waitForTimeout(200);
    assert.ok((await drift()) < 0.1, "schedule at " + width + "x" + height);
  }
  assert.deepEqual(errors, []);
  console.log("restored-data-browser: ok");
} finally {
  await browser.close();
}

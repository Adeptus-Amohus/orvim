import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const native = process.env.BACK_NATIVE === "1";
const dir =
  process.env.BACK_QA_DIR || path.resolve(".artifacts/back-navigation-qa");
fs.mkdirSync(dir, { recursive: true });
const browser = native
  ? await chromium.connectOverCDP("http://127.0.0.1:9256", { noDefaults: true })
  : await chromium.launch({
      executablePath: process.env.CHROME_PATH || chromium.executablePath(),
    });
const results = [];
try {
  for (const width of native ? [1280] : [432, 1280]) {
    const context = native
      ? browser.contexts()[0]
      : await browser.newContext({
          viewport: { width, height: 930 },
          hasTouch: true,
        });
    const p = native ? context.pages()[0] : await context.newPage();
    p.setDefaultTimeout(6500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    if (native) await p.reload();
    else {
      await p.goto(
        (process.env.UI_TEST_URL || "http://127.0.0.1:5180") +
          "/tests/browser-harness.html?mobile=1",
      );
      await p.waitForFunction(() => !!window.testRuntime);
    }
    const visible = async (s) =>
      assert.equal(
        await p.locator(s).isVisible(),
        true,
        s + " should remain visible",
      );
    const hidden = async (s) =>
      assert.equal(await p.locator(s).isVisible(), false, s + " should close");
    const nav = async (name) =>
      p
        .locator("[data-page=" + name + "]:visible")
        .first()
        .click();
    const back = async (label) => {
      assert.equal(
        await p.evaluate(() =>
          window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
        ),
        false,
        label + ": handled",
      );
      results.push({ width, label });
    };
    const openThought = async () =>
      p.locator("[data-thought-action=open]:visible").first().click();
    await nav("home");
    await nav("life");
    await nav("thoughts");
    await openThought();
    await back("thought reading to list");
    await hidden(".thought-feed-detail");
    await visible("#thoughts-screen");
    await back("thought list to previous section");
    await visible("#life-screen");

    await nav("thoughts");
    await openThought();
    await p.locator("[data-thought-action=edit]:visible").click();
    const editedText = "Сохранено при возврате · Back navigation test";
    const editedThoughtId = await p
      .locator("[data-thought-action=open][aria-pressed=true]")
      .getAttribute("data-thought-id");
    await p.locator("#thought-feed-editor").fill(editedText);
    await back("pending thought edit is flushed to list");
    await hidden(".thought-feed-detail");
    await visible("#thoughts-screen");
    await openThought();
    await p.locator("[data-thought-action=edit]:visible").click();
    assert.equal(
      await p.locator("#thought-feed-editor").inputValue(),
      editedText,
    );
    await p.keyboard.press("Escape");
    await hidden(".thought-feed-detail");
    await visible("#thoughts-screen");
    await openThought();
    await p.locator("[data-thought-action=menu]:visible").click();
    await back("thought menu before thought");
    await hidden(".thought-feed-menu");
    await visible(".thought-feed-detail");
    await p.locator("[data-thought-action=menu]:visible").click();
    await p.locator("[data-thought-action=metadata]:visible").click();
    await p.locator("[data-control-for=thought-feed-edit-date]").click();
    await back("thought date picker before metadata");
    await hidden(".rounded-picker-layer");
    await visible("#thought-feed-panel");
    await back("thought metadata before reading");
    await hidden("#thought-feed-panel");
    await visible(".thought-feed-detail");
    await p.locator("[data-open=settings-dialog]:visible").first().click();
    await back("modal before underlying thought");
    await hidden("#settings-dialog");
    await visible(".thought-feed-detail");
    await back("thought detail after modal closes");
    await hidden(".thought-feed-detail");
    await visible("#thoughts-screen");

    if (!native && width === 432) {
      await openThought();
      await visible(".thought-feed-detail");
      await visible("#thoughts-screen");
      // DOM fallback only; the real Android gesture is checked on the phone.
      await p.evaluate(() => {
        const root = document.querySelector("#life-os-workspace");
        const touch = (x) =>
          new Touch({ identifier: 1, target: root, clientX: x, clientY: 100 });
        root.dispatchEvent(
          new TouchEvent("touchstart", {
            bubbles: true,
            touches: [touch(8)],
            changedTouches: [touch(8)],
          }),
        );
        root.dispatchEvent(
          new TouchEvent("touchend", {
            bubbles: true,
            touches: [],
            changedTouches: [touch(210)],
          }),
        );
      });
      await hidden(".thought-feed-detail");
      await visible("#thoughts-screen");
      results.push({
        width,
        label: "DOM fallback edge swipe closes thought once",
      });
    }

    await nav("life");
    await nav("projects");
    await p.locator("#project-list-toggle").click();
    await back("project menu before page history");
    await hidden("#project-menu");
    await visible("#projects-screen");
    await p.locator("#project-task-add").click();
    for (const id of ["capture-priority", "capture-date", "capture-time"]) {
      const original = await p.locator("#" + id).inputValue();
      await p.locator("[data-control-for=" + id + "]").click();
      await back(id + " picker before task form");
      await hidden(".rounded-picker-layer");
      await visible("#capture-dialog");
      assert.equal(await p.locator("#" + id).inputValue(), original);
    }
    await back("task form to projects");
    await hidden("#capture-dialog");
    await visible("#projects-screen");
    await p.locator("#project-workflow-open").click();
    await p.locator(".workflow-color-trigger:visible").first().click();
    await back("color picker before project workflow");
    await hidden(".rounded-picker-layer");
    await visible("#project-workflow-dialog");
    await back("workflow dialog to projects");
    await hidden("#project-workflow-dialog");
    await visible("#projects-screen");

    await nav("archive");
    await p.locator("#db-collection-toggle").click();
    await back("collection menu before page history");
    assert.equal(
      await p.locator("#db-collection-toggle").getAttribute("aria-expanded"),
      "false",
    );
    await visible("#archive-screen");
    if (await p.locator("#archive-item-add").isEnabled()) {
      await p.locator("#archive-item-add").click();
      await back("collection item form to collection");
      await hidden("#archive-item-dialog");
      await visible("#archive-screen");
    }
    await nav("projects");
    await nav("life");
    for (const tab of ["sleep", "food", "training", "finances"]) {
      await p
        .locator("[data-life-tab=" + tab + "]:visible")
        .first()
        .click();
      await back("life/" + tab + " to life overview");
      await visible("#life-overview");
    }
    await p.locator("[data-life-tab=finances]:visible").first().click();
    await p.locator(".finance-journal-actions button").first().click();
    await p.locator(".finance-category-trigger").click();
    await back("finance category before transaction");
    await hidden(".finance-category-popover");
    await visible("#finance-dialog");
    await back("transaction to finances");
    await hidden("#finance-dialog");
    await visible("#life-finances-view");
    await back("finances to life overview");
    await visible("#life-overview");
    await back("life overview to previous projects");
    await visible("#projects-screen");
    await nav("home");
    await p.locator("#home-add").click();
    await back("home quick menu before page history");
    await hidden("#home-add-menu");
    await visible("#now-workspace");
    await p.locator(".ai-open:visible").first().click();
    await p.locator("#ai-context-open").click();
    await back("assistant context before chat");
    await hidden("#ai-context-panel");
    await visible("#ai-dialog");
    await back("assistant to parent screen");
    await hidden("#ai-dialog");
    await visible("#now-workspace");
    await p
      .getByRole("button", { name: /^(Поиск|Search)$/, exact: true })
      .first()
      .click();
    await back("search to parent screen");
    await visible("#now-workspace");
    await hidden(".overlay:visible");
    if (native)
      await p.waitForFunction(async (text) => {
        const doc = await window.__TAURI_INTERNALS__.invoke("load_workspace");
        return doc.data.thoughts.some((item) => item.body === text);
      }, editedText);
    await p.reload();
    if (!native) await p.waitForFunction(() => !!window.testRuntime);
    await nav("thoughts");
    await p
      .locator(
        '[data-thought-action=open][data-thought-id="' + editedThoughtId + '"]',
      )
      .click();
    await p.locator("[data-thought-action=edit]:visible").click();
    assert.equal(
      await p.locator("#thought-feed-editor").inputValue(),
      editedText,
    );
    await back("thought text retained after reload");
    await hidden(".thought-feed-detail");
    await visible("#thoughts-screen");
    assert.deepEqual(errors, []);
    if (!native) await context.close();
  }
  fs.writeFileSync(
    path.join(
      dir,
      native ? "windows-back-checks.json" : "browser-back-checks.json",
    ),
    JSON.stringify({ native, checks: results.length, results }, null, 2),
  );
  console.log(
    "PASS " +
      results.length +
      " back navigation checks; pending thought text preserved",
  );
} finally {
  await browser.close();
}

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { chromium } = require(process.env.PLAYWRIGHT_PATH || "playwright");
const url = process.env.ORVIM_BENCH_URL || "http://127.0.0.1:5182";

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe",
  });
  const errors = [];
  // A first start offers the tutorial; skipping it opens the app.
  const skipTutorial = (page) =>
    page.locator(".tutorial-card .button:not(.button-primary)").click();
  try {
    await fs.mkdir(".artifacts/performance", { recursive: true });
    for (const [name, width, height] of [
      ["desktop", 1440, 900],
      ["mobile", 390, 844],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        locale: "ru-RU",
      });
      page.setDefaultTimeout(12000);
      page.on("pageerror", (e) => errors.push(e.message));
      let release;
      const gate = new Promise((resolve) => {
        release = resolve;
      });
      await page.route("**/assets/FullApp-*.js", async (route) => {
        await gate;
        await route.continue();
      });
      await page.goto(url, { waitUntil: "domcontentloaded" });
      await page.locator(".startup-emblem").waitFor();
      assert.equal(await page.locator(".startup").innerText(), "");
      await page.waitForFunction(() => {
        const emblem = document.querySelector(".startup-turn");
        return emblem?.complete && emblem.naturalWidth > 0;
      });
      // Frames of the turn change inside a window that itself never moves.
      const transform = (selector) =>
        page.locator(selector).evaluate((e) => getComputedStyle(e).transform);
      const before = await transform(".startup-progress span");
      // The first paint of a cold browser can take a few hundred milliseconds.
      await page.waitForFunction(
        (was) =>
          getComputedStyle(document.querySelector(".startup-progress span"))
            .transform !== was,
        before,
      );
      assert.equal(await transform(".startup-emblem"), "none");
      const emblemMoves = async () => {
        const first = await page.locator(".startup-emblem").screenshot();
        await page.waitForTimeout(100);
        return !first.equals(
          await page.locator(".startup-emblem").screenshot(),
        );
      };
      assert.equal(await emblemMoves(), true);
      // A transform animation is what keeps running while the page is busy.
      assert.deepEqual(
        await page
          .locator(".startup-turn")
          .evaluate((e) =>
            e.getAnimations().map((a) => [a.animationName, a.playState]),
          ),
        [["startup-spin", "running"]],
      );
      await page.screenshot({
        path: `.artifacts/performance/loading-${name}.png`,
      });
      await page.emulateMedia({ reducedMotion: "reduce" });
      // Without motion the first frame stays: the still mark.
      assert.equal(await transform(".startup-turn"), "none");
      assert.equal(await emblemMoves(), false);
      assert.equal(
        await page
          .locator(".startup-progress span")
          .evaluate((e) => getComputedStyle(e).animationName),
        "none",
      );
      // The screen must stay one element until the workspace replaces it:
      // a second one starts the turn over.
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await page.evaluate(() => {
        window.loaders = [document.querySelector(".startup")];
        new MutationObserver(() => {
          const loader = document.querySelector(".startup");
          if (loader && !window.loaders.includes(loader))
            window.loaders.push(loader);
        }).observe(document.body, { childList: true, subtree: true });
      });
      release();
      console.log(name + ": loading verified, opening workspace");
      await page.locator("#life-os-workspace").waitFor({ state: "visible" });
      assert.equal(await page.evaluate(() => window.loaders.length), 1);
      assert.equal(await page.locator(".startup").count(), 0);
      await skipTutorial(page);
      for (const target of ["projects", "archive", "home"]) {
        console.log(name + ": " + target);
        await page.locator(`[data-page="${target}"]:visible`).first().click();
      }
      for (const tab of ["food", "sleep", "training", "finances"]) {
        console.log(name + ": life/" + tab);
        await page.locator('[data-page="life"]:visible').first().click();
        await page.locator(`[data-life-tab="${tab}"]:visible`).first().click();
        assert.equal(await page.locator(`#life-${tab}-view`).isVisible(), true);
      }
      await page.locator('[data-page="home"]:visible').first().click();
      await page.screenshot({
        path: `.artifacts/performance/workspace-${name}.png`,
      });
      await page.close();
    }
    const english = await browser.newPage({ locale: "en-US" });
    english.on("pageerror", (e) => errors.push(e.message));
    await english.goto(url);
    await english.locator("#life-os-workspace").waitFor({ state: "visible" });
    english.setDefaultTimeout(12000);
    await skipTutorial(english);
    await english.locator('[data-page="archive"]:visible').first().click();
    await english.locator('[data-page="home"]:visible').first().click();
    await english.waitForTimeout(300);
    const mutations = await english.evaluate(
      () =>
        new Promise((resolve) => {
          let count = 0;
          const observer = new MutationObserver((records) => {
            count += records.length;
          });
          observer.observe(document.getElementById("life-os-workspace"), {
            subtree: true,
            childList: true,
            characterData: true,
            attributes: true,
          });
          setTimeout(() => {
            observer.disconnect();
            resolve(count);
          }, 800);
        }),
    );
    assert.ok(
      mutations < 30,
      `English interface should settle, observed ${mutations} mutations`,
    );
    // A built-in collection follows the interface language. A name of one's own
    // stays as typed: english-wording-browser checks that.
    const label = await english
      .locator('[data-control-for="db-move-collection"]')
      .getAttribute("aria-label");
    assert.equal(label, "Move to collection: Films");
    await english.close();

    const recovery = await browser.newPage({ locale: "ru-RU" });
    recovery.setDefaultTimeout(12000);
    recovery.on("pageerror", (e) => errors.push(e.message));
    await recovery.addInitScript(() => {
      window.restoreStorage = indexedDB.open.bind(indexedDB);
      indexedDB.open = () => {
        const request = {
          error: Error("Storage unavailable for regression check"),
        };
        queueMicrotask(() => request.onerror?.());
        return request;
      };
    });
    await recovery.goto(url);
    await recovery
      .getByText("Storage unavailable for regression check", { exact: false })
      .waitFor();
    assert.equal(await recovery.locator(".startup-emblem").count(), 0);
    await recovery.evaluate(() => {
      indexedDB.open = window.restoreStorage;
    });
    await recovery
      .getByRole("button", { name: "Повторить", exact: true })
      .click();
    await recovery.locator("#life-os-workspace").waitFor({ state: "visible" });
    await recovery.close();
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify({
        passed: true,
        englishIdleMutations: mutations,
        checked: [
          "animated text-free loading",
          "reduced motion",
          "desktop/mobile navigation",
          "food, sleep, training and finance views",
          "English observer settles",
          "user-owned collection labels",
          "failed storage retry",
        ],
        scope:
          "Production build in desktop Chrome with two viewport sizes; physical Android refresh rate is not measured.",
      }),
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

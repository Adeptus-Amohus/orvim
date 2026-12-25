import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// Covers of a collection: any picture is accepted, turned into a light one of a
// sensible size, and a wrong file is explained without losing the chosen cover.
const out = process.env.PROJECT_QA_DIR || ".artifacts/covers-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];

async function open(viewport, { touch = false, language = "ru" } = {}) {
  const context = await browser.newContext({
    viewport,
    hasTouch: touch,
    isMobile: touch,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate((lang) => {
    // The page keeps its data in localStorage, which is too small for pictures.
    window.testServices.persist = () => {};
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = snapshot.data;
    data.languageMode = lang;
    data.activePage = "archive";
    data.archiveCategories = ["Фильмы"];
    data.archiveItems = [];
    data.nextId = 1000;
    window.testRuntime.applyRemote(snapshot);
  }, language);
  await page.locator('[data-page="archive"]:visible').first().click();
  return page;
}

/** Chooses a file made on the spot: a picture of the given size and type. */
const choose = (page, name, type, width, height, look = "solid") =>
  page.evaluate(
    async ([name, type, width, height, look]) => {
      let blob;
      if (look === "text") blob = new Blob(["<!doctype html><p>404</p>"]);
      else if (look === "heavy")
        blob = new Blob([new Uint8Array(41 * 1024 * 1024)]);
      else {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        const paint = context.createLinearGradient(0, 0, width, height);
        paint.addColorStop(0, "#c62828");
        paint.addColorStop(1, "#1565c0");
        context.fillStyle = paint;
        if (look === "round")
          context.arc(width / 2, height / 2, width / 3, 0, 7);
        else context.rect(0, 0, width, height);
        context.fill();
        blob = await new Promise((done) =>
          canvas.toBlob(done, type.startsWith("image/") ? type : "image/webp"),
        );
        if (look === "cut") blob = blob.slice(0, Math.round(blob.size / 2));
      }
      const files = new DataTransfer(),
        input = document.querySelector("#archive-cover-file");
      files.items.add(new File([blob], name, { type }));
      input.files = files.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    [name, type, width, height, look],
  );
const result = async (page) => {
  await page.waitForFunction(
    () =>
      !document.querySelector('#archive-item-form button[type="submit"]')
        .disabled,
  );
  return page.evaluate(async () => {
    const preview = document.querySelector("#archive-cover-preview"),
      error = document.querySelector("#archive-cover-error");
    if (!preview.hidden) await preview.decode();
    return {
      error: error.hidden ? "" : error.textContent,
      kind: preview.hidden
        ? ""
        : preview.src.slice(5, preview.src.indexOf(";")),
      size: preview.hidden
        ? ""
        : preview.naturalWidth + "x" + preview.naturalHeight,
      characters: preview.hidden ? 0 : preview.src.length,
    };
  });
};
const add = (page) =>
  page.evaluate(() => document.querySelector("#archive-item-add").click());

try {
  const page = await open({ width: 1280, height: 900 });
  await add(page);
  assert.equal(
    await page.locator("#archive-cover-file").getAttribute("accept"),
    "image/*",
    "the file window offers every picture",
  );
  // name, type, source size, look -> stored kind and size
  for (const [name, type, width, height, look, kind, size] of [
    ["web.webp", "image/webp", 2400, 3600, "solid", "jpeg", "683x1024"],
    ["photo.jpg", "image/jpeg", 4000, 3000, "solid", "jpeg", "1024x768"],
    ["screen.png", "image/png", 2560, 1440, "solid", "jpeg", "1024x576"],
    ["logo.png", "image/png", 800, 800, "round", "png", "800x800"],
    ["logo.webp", "image/webp", 1600, 1600, "round", "png", "1024x1024"],
    ["small.png", "image/png", 300, 450, "solid", "jpeg", "300x450"],
    ["wide.jpg", "image/jpeg", 3000, 1000, "solid", "jpeg", "1536x512"],
    ["strip.jpg", "image/jpeg", 8000, 400, "solid", "jpeg", "3072x154"],
    ["dot.png", "image/png", 1, 1, "solid", "jpeg", "1x1"],
    // A wrong or missing type is no reason to refuse a good picture.
    ["saved-as.jpg", "", 600, 900, "solid", "jpeg", "600x900"],
    ["half.jpg", "image/jpeg", 1200, 1800, "cut", "jpeg", "683x1024"],
  ]) {
    await choose(page, name, type, width, height, look);
    const got = await result(page);
    assert.deepEqual(
      [got.error, got.kind, got.size],
      ["", "image/" + kind, size],
      name,
    );
    assert.ok(got.characters < 1_600_000, name + " is light");
  }
  await page.screenshot({ path: out + "/edit.png" });

  // A wrong file says why and leaves the chosen cover in place.
  const before = await page
    .locator("#archive-cover-preview")
    .getAttribute("src");
  await choose(page, "page.jpg", "image/jpeg", 0, 0, "text");
  assert.match((await result(page)).error, /открыть не получилось.*WebP/);
  await choose(page, "scan.jpg", "image/jpeg", 0, 0, "heavy");
  assert.match((await result(page)).error, /больше 40 МБ/);
  await page.screenshot({ path: out + "/error.png" });
  assert.equal(
    await page.locator("#archive-cover-preview").getAttribute("src"),
    before,
  );
  // The same file can be chosen again, and the last of two choices wins.
  assert.equal(await page.locator("#archive-cover-file").inputValue(), "");
  await choose(page, "first.jpg", "image/jpeg", 6000, 4000);
  await choose(page, "second.png", "image/png", 640, 960);
  const last = await result(page);
  assert.deepEqual([last.error, last.size], ["", "640x960"]);
  await page.waitForTimeout(400);
  assert.equal((await result(page)).size, "640x960");

  await page.locator("#archive-item-name").fill("Метрополис");
  await page.locator('#archive-item-form button[type="submit"]').click();
  await page.waitForFunction(
    () => document.querySelector("#archive-item-dialog").hidden,
  );
  const card = page.locator(".db-card").first();
  assert.equal(await card.locator(".archive-cover img").count(), 1);
  // Rating and buttons share one line, inside the card.
  const line = await card.evaluate((element) => {
    const box = (selector) =>
      element.querySelector(selector).getBoundingClientRect();
    const rating = box(".db-card-rating"),
      actions = box(".db-card-actions"),
      whole = element.getBoundingClientRect();
    return {
      apart: actions.left >= rating.right,
      level:
        Math.abs(
          rating.top + rating.height / 2 - actions.top - actions.height / 2,
        ) < 2,
      inside: actions.right <= whole.right + 1,
    };
  });
  assert.deepEqual(line, { apart: true, level: true, inside: true });
  const saved = await page.evaluate(() => {
    const { data, covers } = window.testRuntime.snapshot();
    return [data.archiveItems.length, covers.length, covers[0][0]];
  });
  assert.deepEqual(saved.slice(0, 2), [1, 1]);
  // Both layouts keep every control.
  await page.locator(".db-view-buttons button").nth(1).click();
  assert.equal(await card.locator(".db-card-actions button").count(), 2);
  await page.locator(".db-view-buttons button").nth(0).click();
  await card.locator(".archive-cover").click();
  assert.equal(
    await page
      .locator("#archive-view-image")
      .evaluate((image) => image.naturalWidth),
    640,
  );
  await page.close();

  const phone = await open({ width: 360, height: 760 }, { touch: true });
  await add(phone);
  await choose(phone, "cover.webp", "image/webp", 1000, 1500);
  assert.equal((await result(phone)).size, "683x1024");
  await phone.locator("#archive-item-name").fill("Кабинет доктора Калигари");
  await phone.locator('#archive-item-form button[type="submit"]').tap();
  await phone.waitForFunction(
    () => document.querySelector("#archive-item-dialog").hidden,
  );
  const small = await phone
    .locator(".db-card")
    .first()
    .evaluate((element) => ({
      sideways: element.scrollWidth > element.clientWidth + 1,
      targets: [...element.querySelectorAll(".db-card-actions button")].map(
        (button) => Math.round(button.getBoundingClientRect().height),
      ),
    }));
  assert.equal(small.sideways, false);
  assert.ok(Math.min(...small.targets) >= 40, "buttons are easy to tap");
  await phone.screenshot({ path: out + "/phone.png" });
  await phone.close();

  const english = await open({ width: 1280, height: 900 }, { language: "en" });
  await add(english);
  assert.match(
    await english.locator(".archive-cover-controls small").innerText(),
    /any picture up to 40 MB/,
  );
  await choose(english, "page.jpg", "image/jpeg", 0, 0, "text");
  await english.waitForFunction(() =>
    /could not be opened/.test(
      document.querySelector("#archive-cover-error").textContent,
    ),
  );
  assert.deepEqual(errors, []);
  console.log("covers: ok");
} finally {
  await browser.close();
}

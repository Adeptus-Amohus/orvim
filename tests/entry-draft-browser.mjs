import { chromium } from "playwright";
import assert from "node:assert/strict";

// What is typed over an entry of the database survives a closed window, but it
// never hides newer data: only the changed fields are kept as a draft.
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("pageerror", (error) => errors.push(error.message));

const entry = () =>
  page.evaluate(() =>
    window.testRuntime.snapshot().data.archiveItems.find((x) => x.id === 501),
  );
const drafts = () =>
  page.evaluate(
    () => window.testRuntime.snapshot().data.uiPreferences.databaseDrafts || {},
  );
/** The entry changes outside of its window: on the card or on another device. */
const change = (fields, draft) =>
  page.evaluate(
    ([values, kept]) => {
      const snapshot = JSON.parse(
        JSON.stringify(window.testRuntime.snapshot()),
      );
      Object.assign(
        snapshot.data.archiveItems.find((x) => x.id === 501),
        values,
      );
      if (kept) snapshot.data.uiPreferences.databaseDrafts = { 501: kept };
      window.testRuntime.applyRemote(snapshot);
    },
    [fields, draft],
  );
const window_ = page.locator("#archive-item-dialog"),
  notice = page.locator("#archive-item-dialog .db-draft-notice"),
  review = page.locator("#archive-item-review"),
  edit = async (name = "Дюна") => {
    await page.locator(`button[aria-label="Изменить: ${name}"]`).click();
    await window_.waitFor();
  },
  close = async (how) => {
    await window_
      .locator(how === "cancel" ? ".button[data-close]" : ".close")
      .click();
    await window_.waitFor({ state: "hidden" });
  };

try {
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 40;
    Object.assign(snapshot.data, {
      languageMode: "ru",
      activePage: "archive",
      archiveCategories: ["Фильмы"],
      archiveItems: [
        {
          id: 501,
          name: "Дюна",
          category: "Фильмы",
          kind: "film",
          status: "active",
          statusPhase: "active",
          date: "2026-12-01",
          rating: 3,
          review: "Первый отзыв",
          attachments: [
            {
              name: "билет.txt",
              size: 4,
              data: "data:text/plain;base64,dGVzdA==",
            },
          ],
        },
      ],
      archiveCovers: { 501: canvas.toDataURL("image/png") },
      nextId: 1000,
    });
    delete snapshot.data.uiPreferences.databaseDrafts;
    window.testRuntime.applyRemote(snapshot);
  });

  await page.locator('[data-page="archive"]:visible').first().click();

  // Looking at an entry leaves nothing behind.
  for (const how of ["cross", "cancel"]) {
    await edit();
    await close(how);
    assert.deepEqual(await drafts(), {}, how);
  }
  await change({ rating: 5, review: "Новый отзыв" });
  await edit();
  assert.equal(await review.inputValue(), "Новый отзыв");
  assert.equal(await page.locator("#archive-item-rating").inputValue(), "5");
  assert.equal(await notice.isVisible(), false);

  // Only what was typed is kept, on top of the entry as it is now.
  await review.fill("Недописанный отзыв");
  await close("cross");
  let kept = (await drafts())[501];
  assert.deepEqual(Object.keys(kept).sort(), ["review", "updatedAt"]);
  await change({ rating: 2, status: "done", statusPhase: "done" });
  await edit();
  assert.equal(await notice.isVisible(), true);
  assert.equal(await review.inputValue(), "Недописанный отзыв");
  assert.equal(await page.locator("#archive-item-rating").inputValue(), "2");
  await window_.locator('button[type="submit"]').click();
  await window_.waitFor({ state: "hidden" });
  const saved = await entry();
  assert.deepEqual(
    [saved.review, saved.rating, saved.status, saved.attachments.length],
    ["Недописанный отзыв", 2, "done", 1],
  );
  assert.deepEqual(await drafts(), {});

  // "Cancel" drops the changes; text typed and taken back is not a change.
  await edit();
  await review.fill("Лишнее");
  await close("cancel");
  assert.deepEqual(await drafts(), {});
  await edit();
  assert.equal(await review.inputValue(), "Недописанный отзыв");
  await review.fill("Лишнее");
  await review.fill("Недописанный отзыв");
  await close("cross");
  assert.deepEqual(await drafts(), {});

  // A copy left by an earlier version is dropped when it changes nothing.
  const current = await entry();
  const { id, attachments, ...same } = current;
  await change({}, { ...same, attachments, updatedAt: 1 });
  await edit();
  assert.equal(await notice.isVisible(), false);
  await close("cross");
  assert.deepEqual(await drafts(), {});
  // One that has something else is offered and can be discarded.
  await change({}, { ...same, attachments, review: "Старый", updatedAt: 1 });
  await edit();
  assert.equal(await notice.isVisible(), true);
  assert.equal(await review.inputValue(), "Старый");
  await notice.getByRole("button", { name: "Сбросить" }).click();
  assert.equal(await notice.isVisible(), false);
  assert.equal(await review.inputValue(), "Недописанный отзыв");
  await close("cross");
  assert.deepEqual(await drafts(), {});

  // A new entry keeps everything until it is saved or cancelled.
  await page.locator(".db-add-entry").click();
  await page.locator("#archive-item-name").fill("Новая запись");
  await close("cross");
  assert.equal((await drafts()).new.name, "Новая запись");
  await page.locator(".db-add-entry").click();
  assert.equal(
    await page.locator("#archive-item-name").inputValue(),
    "Новая запись",
  );
  await close("cancel");
  assert.deepEqual(await drafts(), {});

  // A deleted entry takes its draft along.
  await edit();
  await review.fill("Ещё текст");
  await close("cross");
  await edit();
  await page.locator("#archive-item-delete").click();
  assert.equal(await entry(), undefined);
  assert.deepEqual(await drafts(), {});
  await page.getByRole("button", { name: "Отменить", exact: true }).click();
  assert.equal((await entry()).review, "Недописанный отзыв");
  assert.deepEqual(errors, []);
  console.log("entry drafts: ok");
} finally {
  await browser.close();
}

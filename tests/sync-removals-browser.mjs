// Removals from another device are announced, come first and can be refused;
// many differences are answered at once.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } }),
    errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html?mobile=1");
  await page.waitForFunction(() => window.testRuntime && window.testServices);
  await page.evaluate(async () => {
    const { syncDifferences } =
        await import("/src/features/workspace/sync-review.js"),
      local = structuredClone(window.testRuntime.snapshot()),
      thought = (id, title) => ({
        id,
        title,
        body: title,
        date: "2026-12-29",
        context: "Личное",
      });
    local.data.thoughts = [thought(1, "Уйдёт 1"), thought(2, "Уйдёт 2")];
    const incoming = structuredClone(local);
    incoming.data.thoughts = [];
    for (let n = 0; n < 60; n++)
      incoming.data.projects.push({
        ...structuredClone(incoming.data.projects[0]),
        id: 70000 + n,
        _syncId: "new-" + n,
        name: "Новый " + n,
      });
    window.sent = [];
    window.addEventListener("life-os:lan-action", (event) =>
      window.sent.push(event.detail),
    );
    window.send = (detail) =>
      window.dispatchEvent(new CustomEvent("life-os:lan-status", { detail }));
    const conflict = (id, field) => ({
      id,
      collection: "projects",
      uid: "x",
      field,
      kept: field === "_deleted" ? true : "А",
      alternative: field === "_deleted" ? false : "Б",
    });
    window.lanState = {
      mode: "client",
      review: { changes: syncDifferences(local, incoming), transport: "lan" },
      conflicts: [
        conflict("1", "name"),
        conflict("2", "description"),
        conflict("3", "_deleted"),
      ],
    };
    window.send(window.lanState);
  });
  const gear = page.locator('.mobile-settings[data-open="settings-dialog"]');
  assert.ok(await gear.evaluate((b) => b.classList.contains("has-waiting")));
  await page.screenshot({ path: ".artifacts/sync-dot.png" });
  await page.evaluate(() =>
    [...document.querySelectorAll("#lan-settings button")]
      .find((b) => b.textContent === "Сравнить изменения")
      .click(),
  );
  const dialog = page.locator("#sync-review-dialog:visible");
  await dialog.waitFor();
  assert.match(
    await dialog.locator(".sync-review-removed").innerText(),
    /исчезнет записей: 2\./,
  );
  assert.deepEqual(
    (await dialog.locator(".sync-review-object h3").allTextContents())
      .slice(0, 3)
      .map((text) => text.startsWith("Удаление")),
    [true, true, false],
  );
  await page.screenshot({ path: ".artifacts/sync-removals.png" });
  await dialog.locator('input[type="checkbox"]').first().uncheck();
  await dialog.getByRole("button", { name: "Применить выбранное" }).click();
  assert.deepEqual(
    await page.evaluate(() => window.sent.at(-1).args.rejected),
    ["thoughts/1"],
  );
  await page.evaluate(() => {
    // The harness has no second device and answers with an empty state.
    window.send({ ...window.lanState, busy: false });
    document.querySelector("#lan-keep-all").click();
  });
  assert.deepEqual(await page.evaluate(() => window.sent.at(-1)), {
    operation: "resolve",
    args: { id: "*", alternative: false },
  });
  // One ordinary difference and a removal: no common answer.
  await page.evaluate(() =>
    window.send({
      ...window.lanState,
      review: null,
      conflicts: window.lanState.conflicts.slice(1),
    }),
  );
  assert.equal(await page.locator("#lan-keep-all").count(), 0);
  assert.ok(!(await gear.evaluate((b) => b.classList.contains("has-waiting"))));
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks: 9 }));
} finally {
  await browser.close();
}

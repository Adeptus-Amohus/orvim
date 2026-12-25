import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const p = await b.newPage({
    viewport: { width: 432, height: 893 },
    hasTouch: true,
  });
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  const nav = (n) => p.locator(`[data-page="${n}"]:visible`).first().click();
  for (const width of [390, 432, 520]) {
    await p.setViewportSize({ width, height: 893 });
    await nav("projects");
    await p.locator('[data-project-view="board"]').click();
    assert.equal(
      await p
        .locator(".project-board .project-column-body")
        .first()
        .evaluate(
          (e) => getComputedStyle(e).gridTemplateColumns.split(" ").length,
        ),
      1,
    );
    await p.locator("#project-workflow-open").click();
    if (width <= 480)
      assert.equal(
        await p
          .locator(".workflow-row")
          .first()
          .evaluate((e) => {
            const a = e
                .querySelector(".workflow-color-trigger")
                .getBoundingClientRect(),
              b = e.querySelector("input:not([type])").getBoundingClientRect();
            return (
              a.left < b.right &&
              a.right > b.left &&
              a.top < b.bottom &&
              a.bottom > b.top
            );
          }),
        false,
      );
    await p.locator("#project-workflow-dialog .close").click();
  }
  await nav("projects");
  await p.locator('[data-project-view="list"]:visible').click();
  const row = p.locator(".project-table .project-board-card").first();
  const tableLayout = await row.evaluate((e) => {
    const title = e.querySelector(".project-item-name"),
      check = e.querySelector(".task-check").getBoundingClientRect(),
      text = new Range();
    text.selectNodeContents(title);
    const firstLine = text.getClientRects()[0];
    return {
      height: e.getBoundingClientRect().height,
      offset: Math.abs(
        check.top + check.height / 2 - firstLine.top - firstLine.height / 2,
      ),
      menu: getComputedStyle(e.querySelector(".project-card-footer")).display,
    };
  });
  assert.ok(tableLayout.height < 100, "Mobile table stays compact");
  assert.ok(tableLayout.offset < 4, "Checkbox aligns with the first text line");
  assert.equal(
    tableLayout.menu,
    "none",
    "Task title provides editing without a separate menu",
  );
  // The list of thoughts reaches the bottom menu, and its last card can be
  // scrolled above it.
  await p.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    next.data.thoughts = Array.from({ length: 12 }, (_, index) => ({
      id: 7000 + index,
      title: "Мысль " + index,
      body: "Текст мысли",
      context: "Личное",
      date: next.data.selectedDate,
    }));
    window.testRuntime.applyRemote(next);
  });
  await nav("thoughts");
  const feed = () =>
    p.evaluate(() => {
      const box = (selector) =>
          document.querySelector(selector).getBoundingClientRect(),
        cards = [...document.querySelectorAll("#thoughts-list > *")];
      return {
        list: box(".thought-feed-scroll").bottom,
        menu: box(".mobile-nav").top,
        last: cards.at(-1).getBoundingClientRect().bottom,
      };
    });
  assert((await feed()).list >= (await feed()).menu, "no band above the menu");
  await p
    .locator(".thought-feed-scroll")
    .evaluate((e) => (e.scrollTop = e.scrollHeight));
  assert((await feed()).last < (await feed()).menu, "the last card is in view");
  await p
    .locator("#thought-feed-capture")
    .fill("Длинная мысль / Long thought\n".repeat(40));
  await p
    .locator("#thought-feed-capture")
    .evaluate((e) => (e.scrollTop = e.scrollHeight));
  assert.equal(
    await p
      .locator(".thought-input-frame")
      .first()
      .evaluate((e) => parseFloat(getComputedStyle(e).paddingTop)),
    10,
  );
  assert.ok(
    await p.locator("#thought-feed-capture").evaluate((e) => e.scrollTop > 0),
  );
  assert.equal(
    await p
      .locator("#thought-feed-capture")
      .evaluate((e) => getComputedStyle(e).borderTopWidth),
    "0px",
  );
  assert.equal(
    await p
      .locator("#thought-feed-capture")
      .evaluate((e) => getComputedStyle(e).paddingTop),
    "0px",
  );
  assert.ok(
    Math.abs(
      (await p.locator("#thought-capture-topic").boundingBox()).width -
        (await p.locator(".thought-feed-capture-footer").boundingBox()).width,
    ) < 2,
  );
  await p.locator('[data-open="settings-dialog"]:visible').first().click();
  await p.locator("#settings-tab-data").click();
  await p
    .locator(".backup-card")
    .evaluate((e) => (e.closest("details").open = true));
  assert.equal(
    await p
      .locator(".backup-card > .connection-status")
      .evaluate((e) => e.getBoundingClientRect().height),
    0,
  );
  await p.locator("#settings-dialog .close").first().click();
  for (const [count, word, night] of [
    [1, "отметка", "ночь"],
    [2, "отметки", "ночи"],
    [5, "отметок", "ночей"],
    [11, "отметок", "ночей"],
    [21, "отметка", "ночь"],
    [22, "отметки", "ночи"],
  ]) {
    await p.evaluate((n) => {
      const d = window.testRuntime.snapshot(),
        day = window.testDay;
      d.data.checkins = Array.from({ length: n }, (_, i) => ({
        id: 70000 + i,
        at: new Date(day + "T12:00:00").toISOString(),
        mood: 3,
        energy: 3,
        stress: 3,
        note: "",
      }));
      d.data.sleepLogs = Array.from({ length: n }, (_, i) => ({
        id: 80000 + i,
        date: day,
        hours: 8,
        note: "",
      }));
      window.testRuntime.applyRemote(d);
    }, count);
    await p.locator("#mood-month").evaluate((e) => {
      e.value = window.testDay.slice(0, 7);
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await p.locator("#sleep-month").evaluate((e) => {
      e.value = window.testDay.slice(0, 7);
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(
      await p.locator("#mood-count").textContent(),
      count + " " + word,
    );
    assert.match(
      await p.locator("#sleep-average").textContent(),
      new RegExp(count + " " + night + "$"),
    );
    await p.locator("#language-select").evaluate((e) => {
      e.value = "en";
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
    assert.equal(
      await p.locator("#mood-count").textContent(),
      count + (count === 1 ? " check-in" : " check-ins"),
    );
    assert.match(
      await p.locator("#sleep-average").textContent(),
      new RegExp(count + (count === 1 ? " night$" : " nights$")),
    );
    await p.locator("#language-select").evaluate((e) => {
      e.value = "ru";
      e.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }
  console.log(
    "Single-column phone board, separate color/type, full topic width, scrolling frame and empty backup status PASS",
  );
} finally {
  await b.close();
}

// Gestures of accessibility services can reach the page without a pointer
// type. They stand for a finger: cards stay in place unless the handle is held.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.CHROME_PATH || undefined,
});
let checks = 0;
const equal = (actual, expected, message) => {
  assert.equal(actual, expected, message);
  checks++;
};
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      note = (id, title, pinned) => ({
        id,
        title,
        body: "Текст",
        date: window.testDay,
        context: "Личное",
        pinned,
      });
    next.data.thoughts = [
      note(901, "Закреплено", true),
      note(902, "Первая", false),
      note(903, "Вторая", false),
    ];
    window.testRuntime.applyRemote(next);
  });
  const nav = (name) =>
    page.locator(`[data-page="${name}"]:visible`).first().click();
  /** Presses the element, moves and tells whether anything is being dragged. */
  const drags = (selector, kind, mark, dx = 0, dy = -30) =>
    page
      .locator(selector)
      .first()
      .evaluate(
        (node, { kind, mark, dx, dy }) => {
          const box = node.getBoundingClientRect(),
            x = box.x + box.width / 2,
            y = box.y + box.height / 2,
            send = (type, moved) =>
              node.dispatchEvent(
                new PointerEvent(type, {
                  bubbles: true,
                  cancelable: true,
                  pointerId: 1,
                  isPrimary: true,
                  button: 0,
                  buttons: 1,
                  pointerType: kind,
                  clientX: x + (moved ? dx : 0),
                  clientY: y + (moved ? dy : 0),
                }),
              );
          send("pointerdown", false);
          send("pointermove", true);
          const started = Boolean(document.querySelector(mark));
          send("pointercancel", true);
          return started;
        },
        { kind, mark, dx, dy },
      );

  await nav("thoughts");
  const refusal = page.getByText("Закреплённую мысль нельзя переместить"),
    pinned = '.thought-feed-note[data-thought-id="901"]',
    plain = '.thought-feed-note[data-thought-id="902"]',
    ghost = ".thought-order-ghost";
  for (const kind of ["touch", ""]) {
    await drags(pinned, kind, ghost);
    equal(await refusal.count(), 0, `a swipe over a pinned thought «${kind}»`);
    equal(await drags(plain, kind, ghost), false, `a swipe «${kind}»`);
    equal(
      await drags(plain + " .thought-order-grip", kind, ghost),
      true,
      `the handle of a thought «${kind}»`,
    );
  }
  equal(await drags(plain, "mouse", ghost), true, "a mouse holds the thought");

  await nav("projects");
  await page.locator('[data-project-view="board"]').click();
  const card = ".project-board .project-board-card",
    copy = ".project-drag-ghost";
  for (const kind of ["touch", ""]) {
    equal(
      await drags(card, kind, copy),
      false,
      `a swipe over a task «${kind}»`,
    );
    equal(
      await drags(card + " .project-drag-handle", kind, copy),
      true,
      `the handle of a task «${kind}»`,
    );
  }
  equal(await drags(card, "mouse", copy), true, "a mouse holds the task");

  await nav("life");
  await page.locator('[data-life-tab="training"]:visible').click();
  const strip = ".training-days",
    moving = ".training-days.is-dragging";
  for (const kind of ["touch", ""])
    equal(
      await drags(strip, kind, moving, -40, 0),
      false,
      `days are scrolled by the system «${kind}»`,
    );
  equal(
    await drags(strip, "mouse", moving, -40, 0),
    true,
    "a mouse moves days",
  );
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

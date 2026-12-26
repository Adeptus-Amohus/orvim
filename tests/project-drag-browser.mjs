import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const out =
  process.env.PROJECT_QA_DIR ||
  (process.env.ORVIM_QA_ROOT || (await import("node:os")).tmpdir()) +
    "/project-drag-qa";
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH });
try {
  const c = await b.newContext({
      viewport: { width: 432, height: 893 },
      isMobile: true,
      hasTouch: true,
    }),
    p = await c.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await p.waitForFunction(() => !!window.testRuntime);
  await p.locator('[data-page="projects"]:visible').first().click();
  await p.evaluate(() => {
    const d = window.testRuntime.snapshot(),
      context = d.data.projects[0].name;
    d.data.tasks = Array.from({ length: 70 }, (_, i) => ({
      id: 91000 + i,
      title: "Задача для переноса " + i,
      context,
      done: false,
      status: "planned",
      description: "",
      order: i,
    }));
    d.data.events = [];
    window.testRuntime.applyRemote(d);
  });
  const cdp = await c.newCDPSession(p);
  let point;
  const start = async (x, y) => {
      point = { x, y };
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchStart",
        touchPoints: [point],
      });
    },
    move = async (x, y) => {
      point = { x, y };
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [point],
      });
      await p.waitForTimeout(20);
    },
    end = () =>
      cdp.send("Input.dispatchTouchEvent", {
        type: "touchEnd",
        touchPoints: [],
      });
  for (const view of ["board", "list"]) {
    await p.locator(`[data-project-view="${view}"]`).click();
    const card = p.locator('.project-board-card[data-item-id="91000"]'),
      title = card.locator(".project-item-name");
    await title.scrollIntoViewIfNeeded();
    const r = await title.boundingBox(),
      before = await p.evaluate(
        () =>
          document.querySelector(".main").scrollTop +
          document.scrollingElement.scrollTop,
      );
    await start(r.x + r.width / 2, r.y + 20);
    for (let i = 1; i <= 8; i++)
      await move(r.x + r.width / 2, r.y + 20 - i * 18);
    await end();
    await p.waitForTimeout(300);
    console.log(
      "scroll",
      view,
      before,
      await p.evaluate(() => ({
        main: document.querySelector(".main").scrollTop,
        doc: document.scrollingElement.scrollTop,
        anc: [
          ...document
            .querySelector(".project-item-name")
            .parentElement.parentElement.parentElement.querySelectorAll("*"),
        ]
          .slice(0, 1)
          .map((e) => getComputedStyle(e).touchAction),
      })),
    );
    assert.ok(
      (await p.evaluate(
        () =>
          document.querySelector(".main").scrollTop +
          document.scrollingElement.scrollTop,
      )) >
        before + 30,
      "Swipe on title must scroll " + view,
    );
    assert.equal(await p.locator(".project-drag-ghost").count(), 0);
    const grip = card.locator(".project-drag-handle");
    await grip.scrollIntoViewIfNeeded();
    const h = await grip.boundingBox();
    assert.ok(h.width >= 44 && h.height >= 44);
    await start(h.x + h.width / 2, h.y + h.height / 2);
    await move(h.x + h.width / 2, h.y + h.height / 2 + 10);
    await p.locator(".project-drag-stages").waitFor();
    const nearby = await p.locator(".project-drag-stages").boundingBox();
    const grabY = h.y + h.height / 2 + 10;
    assert.ok(
      Math.min(
        Math.abs(nearby.y - grabY),
        Math.abs(nearby.y + nearby.height - grabY),
      ) < 100,
      "Stage targets stay near the original grip, not at the screen top",
    );
    const scrollBefore = await p.evaluate(
        () =>
          document.querySelector(".main").scrollTop +
          document.scrollingElement.scrollTop,
      ),
      bottom = await p
        .locator(".mobile-nav")
        .evaluate((e) => e.getBoundingClientRect().top);
    await move(210, bottom - 12);
    await p.waitForTimeout(850);
    assert.ok(
      (await p.evaluate(
        () =>
          document.querySelector(".main").scrollTop +
          document.scrollingElement.scrollTop,
      )) >
        scrollBefore + 150,
      "Stationary edge drag must scroll " + view,
    );
    const target = p.locator(
        '.project-drag-stage[data-stage-id="' +
          (view === "board" ? "active" : "done") +
          '"]',
      ),
      t = await target.boundingBox();
    await move(t.x + t.width / 2, t.y + t.height / 2);
    await p.screenshot({ path: out + "/drag-" + view + ".png" });
    await end();
    await p.waitForTimeout(150);
    assert.equal(
      (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks.find(
        (x) => x.id === 91000,
      ).status,
      view === "board" ? "active" : "done",
    );
    assert.equal(await p.locator(".project-drag-stages").count(), 0);
  }
  const cancelGrip = p.locator(
    '.project-board-card[data-item-id="91001"] .project-drag-handle',
  );
  await cancelGrip.scrollIntoViewIfNeeded();
  const cancelRect = await cancelGrip.boundingBox();
  await start(cancelRect.x + 22, cancelRect.y + 22);
  await move(cancelRect.x + 22, cancelRect.y + 35);
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  assert.equal(await p.locator(".project-drag-ghost").count(), 0);
  assert.equal(await p.locator(".project-drag-stages").count(), 0);
  assert.equal(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks.find(
      (x) => x.id === 91001,
    ).status,
    "planned",
  );
  await p.reload();
  await p.waitForFunction(() => !!window.testRuntime);
  assert.equal(
    (await p.evaluate(() => window.testRuntime.snapshot())).data.tasks.find(
      (x) => x.id === 91000,
    ).done,
    true,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Touch title swipe scroll, 44px grip, stationary edge autoscroll, board/list direct stage drop and persistence PASS",
  );
} finally {
  await b.close();
}

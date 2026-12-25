// Pages share one window scroll. A page opened from the menu starts at its
// beginning, and going back returns to the place that was left.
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
  for (const [width, height] of [
    [360, 640],
    [1280, 640],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      hasTouch: width < 700,
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
    await page.waitForFunction(() => !!window.testRuntime);
    await page.evaluate(() => {
      const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
        project = next.data.projects.find((item) => !item.system);
      for (let i = 0; i < 24; i++)
        next.data.tasks.push({
          ...next.data.tasks[0],
          id: 7000 + i,
          title: "Задача " + i,
          context: project.name,
          projectId: project.id,
          done: false,
          date: window.testDay,
        });
      window.testRuntime.applyRemote(next);
    });
    const nav = (name) =>
        page.locator(`[data-page="${name}"]:visible`).first().click(),
      top = () => page.evaluate(() => Math.round(window.scrollY)),
      scroll = async (value) => {
        await page.evaluate((value) => window.scrollTo(0, value), value);
        await page.waitForFunction(
          () =>
            new Promise((done) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => done(true)),
              ),
            ),
        );
        return top();
      },
      back = () =>
        page.evaluate(() =>
          window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
        ),
      where = `${width} px`;

    await nav("projects");
    await page.locator('[data-project-view="board"]').click();
    equal(await scroll(240), 240, `${where}: the page of projects is long`);
    await nav("home");
    equal(await top(), 0, `${where}: the home page opens at the top`);
    const home = await scroll(60);
    await nav("life");
    equal(await top(), 0, `${where}: the overview opens at the top`);
    await page.locator('[data-life-tab="finances"]:visible').first().click();
    equal(await top(), 0, `${where}: a section opens at the top`);
    await back();
    equal(await top(), 0, `${where}: back in the overview`);
    await back();
    equal(await top(), home, `${where}: back at the place on the home page`);
    await back();
    equal(await top(), 240, `${where}: back at the place in projects`);
    // Drawing the same page again leaves it where it is.
    await page.evaluate(() =>
      window.testRuntime.applyRemote(window.testRuntime.snapshot()),
    );
    equal(await top(), 240, `${where}: new data do not move the page`);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

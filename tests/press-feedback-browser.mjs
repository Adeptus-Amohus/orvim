import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
const dir =
    process.env.PRESS_QA_DIR || path.resolve(".artifacts/press-feedback-qa"),
  native = process.env.PRESS_NATIVE === "1",
  b = native
    ? await chromium.connectOverCDP("http://127.0.0.1:9256", {
        noDefaults: true,
      })
    : await chromium.launch({
        executablePath: process.env.CHROME_PATH || chromium.executablePath(),
      }),
  p = native
    ? b.contexts()[0].pages()[0]
    : await b.newPage({
        viewport: { width: 432, height: 930 },
        isMobile: true,
        hasTouch: true,
      });
fs.mkdirSync(dir, { recursive: true });
const results = [],
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
p.setDefaultTimeout(6000);
try {
  if (!native) {
    await p.goto("http://127.0.0.1:5180/tests/browser-harness.html");
    await p.waitForFunction(() => !!window.testRuntime);
  } else
    await p.waitForSelector("#project-workflow-open", { state: "attached" });
  const audit = async (name) => {
    const r = await p.evaluate(() => {
      const nodes = [...document.querySelectorAll("body *")],
        bad = nodes.filter((e) => {
          const color = getComputedStyle(e).webkitTapHighlightColor;
          // Chromium returns no computed style for unrendered native OPTIONs.
          return color && color !== "rgba(0, 0, 0, 0)";
        });
      return {
        nodes: nodes.length,
        pointerFocusOutline: document
          .querySelector('#life-os-workspace[data-input-mode="pointer"]')
          ?.contains(document.activeElement)
          ? getComputedStyle(document.activeElement).outlineStyle
          : null,
        interactive: document.querySelectorAll(
          "button,input,textarea,select,a,summary,[role=button]",
        ).length,
        bad: bad.slice(0, 8).map((e) => ({
          node: e.tagName,
          id: e.id,
          cls: e.className,
          color: getComputedStyle(e).webkitTapHighlightColor,
        })),
      };
    });
    assert.deepEqual(r.bad, [], name + ": opaque tap overlay");
    if (r.pointerFocusOutline !== null)
      assert.equal(
        r.pointerFocusOutline,
        "none",
        name + ": unexpected pointer focus outline",
      );
    results.push({ name, ...r });
  };
  const close = async () => {
    await p
      .locator(".rounded-picker-layer:visible .close")
      .evaluateAll((es) => es.forEach((e) => e.click()));
    await p
      .locator(
        ".overlay:visible .dialog-head .close,.overlay:visible .dialog-head [data-close]",
      )
      .evaluateAll((es) => es.forEach((e) => e.click()));
  };
  const nav = async (n) => {
    await close();
    await p
      .locator("[data-page=" + n + "]:visible")
      .first()
      .click();
  };
  for (const theme of ["light", "dark"]) {
    await p
      .locator("button[data-appearance=" + theme + "]")
      .evaluate((e) => e.click());
    for (const n of ["home", "life", "thoughts", "projects", "archive"]) {
      await nav(n);
      await audit(theme + "/" + n);
    }
    await nav("life");
    for (const name of ["sleep", "food", "finances", "training"]) {
      const back = p.locator("#life-overview-back:visible");
      if (await back.count()) await back.click();
      await p
        .locator("[data-life-tab=" + name + "]:visible")
        .first()
        .click();
      await audit(theme + "/life/" + name);
    }
    await nav("projects");
    for (const v of ["board", "list"]) {
      await p.locator("[data-project-view=" + v + "]").click();
      await audit(theme + "/projects/" + v);
    }
    await p.locator("#project-list-toggle").click();
    await audit(theme + "/project-menu");
    await p.keyboard.press("Escape");
    await p.locator("#project-task-add").click();
    await audit(theme + "/task-create");
    const color = p.locator("#capture-form [data-tone-value=pine]");
    await color.click();
    assert.equal(await color.getAttribute("aria-pressed"), "true");
    assert.notEqual(
      await color.evaluate((e) => getComputedStyle(e, "::after").content),
      "none",
    );
    await p.keyboard.press("Tab");
    const keyboard = await p.evaluate(() => ({
      mode: document.querySelector("#life-os-workspace").dataset.inputMode,
      outline: getComputedStyle(document.activeElement).outlineStyle,
    }));
    assert.equal(keyboard.mode, "keyboard");
    assert.equal(keyboard.outline, "solid");
    await close();
    await p.locator(".project-item-name:visible").first().click();
    await audit(theme + "/task-edit");
    await close();
    await p.locator("#project-workflow-open").click();
    await audit(theme + "/workflow");
    await close();
    await nav("home");
    await p.locator("#event-open").evaluate((button) => button.click());
    await audit(theme + "/event-editor");
    await close();
    await p.locator("[data-open=settings-dialog]:visible").first().click();
    for (const tab of ["appearance", "notifications", "data", "connections"]) {
      const button = p.locator("#settings-tab-" + tab);
      await button.click();
      await audit(theme + "/settings/" + tab);
    }
    await close();
    await nav("home");
    await p
      .getByRole("button", { name: /^(Поиск|Search)$/, exact: true })
      .first()
      .click();
    await audit(theme + "/search");
    await close();
    await p.locator(".ai-open:visible").first().click();
    await audit(theme + "/assistant");
    await close();
  }
  await nav("projects");
  await p.locator("#project-task-add").click();
  await p.locator("#capture-form [data-tone-value=pine]").click();
  const cdp = await p.context().newCDPSession(p);
  const button = p.locator("#capture-form [data-tone-value=winter]");
  await button.scrollIntoViewIfNeeded();
  const r = await button.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await p.mouse.down();
  await p.locator("#capture-form .tone-field").screenshot({
    path: dir + "/" + (native ? "windows" : "browser") + "-mouse-pressed.png",
  });
  await p.mouse.up();
  await p.locator("#capture-form [data-tone-value=pine]").click();
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }],
  });
  await p.locator("#capture-form .tone-field").screenshot({
    path: dir + "/" + (native ? "windows" : "browser") + "-pressed.png",
  });
  assert.equal(
    await button.evaluate((e) => getComputedStyle(e).webkitTapHighlightColor),
    "rgba(0, 0, 0, 0)",
  );
  await cdp.send("Input.dispatchTouchEvent", {
    type: "touchCancel",
    touchPoints: [],
  });
  await cdp.detach();
  await close();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    dir + "/" + (native ? "windows" : "browser") + "-press-audit.json",
    JSON.stringify({ native, states: results.length, results }, null, 2),
  );
  console.log(
    "PASS transparent tap overlay across " +
      results.length +
      " states; selected ring and keyboard focus preserved",
  );
} finally {
  await b.close();
}

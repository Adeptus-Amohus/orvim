// Small marks stay readable: the numbers of coloured days, the ticks, the clock
// beside its button. What a finger presses is large enough, also in windows.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const origin = process.env.UI_TEST_URL || "http://127.0.0.1:5180";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
let checks = 0;
const ok = (value, message) => {
  assert.ok(value, message);
  checks++;
};

async function open(width, height, touch, dense) {
  const context = await (dense || browser).newContext({
    viewport: { width, height },
    hasTouch: touch,
    isMobile: touch,
    deviceScaleFactor: dense ? 2.5 : 1,
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(origin + "/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.addStyleTag({ content: "* { transition: none !important; }" });
  await page.evaluate(() => {
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      { data } = snapshot,
      yesterday = new Date(window.testDay + "T12:00:00"),
      task = { context: "Проверка", date: window.testDay, done: false };
    yesterday.setDate(yesterday.getDate() - 1);
    data.tasks.push(
      {
        ...task,
        id: 901,
        title: "Вчерашняя",
        date: yesterday.toLocaleDateString("en-CA"),
      },
      { ...task, id: 902, title: "Встреча", done: true },
    );
    data.workouts = [
      {
        id: 903,
        trainingKey: "readable-marks",
        name: "Силовая",
        focus: "Сила",
        date: window.testDay,
        time: "17:00",
        duration: 30,
        done: false,
        result: "",
        entries: [],
      },
    ];
    data.nextId = 1000;
    window.testRuntime.applyRemote(snapshot);
    // Pixels are compared: computed colours come as lch(), oklch() or color().
    const pen = Object.assign(document.createElement("canvas"), {
        width: 1,
        height: 1,
      }).getContext("2d", { willReadFrequently: true }),
      light = (...layers) => {
        for (const layer of layers) {
          pen.fillStyle = layer;
          pen.fillRect(0, 0, 1, 1);
        }
        const [red, green, blue] = [...pen.getImageData(0, 0, 1, 1).data].map(
          (value) =>
            value / 255 <= 0.04045
              ? value / 3294.6
              : ((value / 255 + 0.055) / 1.055) ** 2.4,
        );
        return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      };
    window.contrast = (text, ground) => {
      const pair = [light(ground, text), light(ground)];
      return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05);
    };
  });
  return page;
}
const go = (page, name) =>
  page.locator(`[data-page="${name}"]:visible`).first().click();
const press = (page, selector) =>
  page.evaluate(
    (selector) => document.querySelector(selector).click(),
    selector,
  );
async function paint(page, appearance, colour) {
  await page.evaluate(
    ([appearance, colour]) => {
      document.querySelector(`button[data-appearance="${appearance}"]`).click();
      if (colour[0] !== "#") {
        document.querySelector(`button[data-theme="${colour}"]`).click();
        return;
      }
      const field = document.querySelector("#custom-color");
      field.value = colour;
      field.dispatchEvent(new Event("input", { bubbles: true }));
    },
    [appearance, colour],
  );
  await page.waitForFunction(
    ([appearance, colour]) => {
      const root = document.querySelector("#life-os-workspace");
      return (
        root.dataset.renderedAppearance === appearance &&
        (colour[0] === "#"
          ? root.dataset.palette === "custom" &&
            root.style.getPropertyValue("--lo-custom-color") === colour
          : root.dataset.palette === colour)
      );
    },
    [appearance, colour],
  );
}

try {
  const page = await open(1280, 900, false);
  // Four ready schemes and three own colours, in both appearances.
  const looks = ["light", "dark"].flatMap((appearance) =>
    ["sun", "pine", "scarlet", "winter", "#8c6ad8", "#10204a", "#ffee00"].map(
      (colour) => [appearance, colour],
    ),
  );
  const maps = {
    month: [".month-day", 4],
    sleep: [".sleep-month-grid .life-day-cell", 5],
    mood: [".mood-month-grid .life-day-cell", 5],
  };
  for (const [name, [cells, top]] of Object.entries(maps)) {
    await go(page, name === "month" ? "home" : "life");
    if (name === "month") await press(page, "#month-toggle");
    else if (name === "sleep")
      await press(page, '#life-overview [data-life-tab="sleep"]');
    else await press(page, "#life-checkin-open");
    if (await page.locator("#state-dialog").isVisible())
      await page.keyboard.press("Escape");
    for (const [appearance, colour] of looks) {
      await paint(page, appearance, colour);
      const found = await page.evaluate(
        ([cells, top]) =>
          [...document.querySelectorAll(cells)]
            .filter((day) => !day.disabled && day.dataset.outside !== "true")
            .slice(0, top + 1)
            .map((day, level) => {
              day.dataset.level = level;
              const style = getComputedStyle(day);
              return window.contrast(style.color, style.backgroundColor);
            }),
        [cells, top],
      );
      assert.equal(found.length, top + 1, name);
      found.forEach((value, level) =>
        ok(
          value >= 4.5,
          `${name}, ${appearance} ${colour}, shade ${level}: ${value.toFixed(2)}`,
        ),
      );
      // The same colours are used for "Now", for dates and for ticks.
      if (name !== "month") continue;
      const text = await page.locator(".calendar-now").evaluate((button) => {
        const style = getComputedStyle(button);
        return window.contrast(style.color, style.backgroundColor);
      });
      ok(text >= 4.5, `now, ${appearance} ${colour}: ${text.toFixed(2)}`);
    }
    if (name === "month") await press(page, "#day-toggle");
    await go(page, "life");
    if (await page.locator("#life-overview-back").isVisible())
      await page.locator("#life-overview-back").click();
  }
  await paint(page, "light", "sun");
  const moon = await page
    .locator(".sleep-moon-rating .rating-star > svg")
    .first()
    .evaluate((icon) => window.contrast(getComputedStyle(icon).stroke, "#fff"));
  ok(moon >= 3, `the outline of an empty moon: ${moon.toFixed(2)}`);

  // One tick in every window: the drawn one, without the tick of the system.
  for (const appearance of ["light", "dark"]) {
    await paint(page, appearance, "sun");
    for (const [name, opener, box] of [
      ["home", "#overdue-open", ".overdue-choice input"],
      ["projects", "#project-workflow-open", ".workflow-final input:checked"],
    ]) {
      await go(page, name);
      await page.locator(opener).click();
      const mark = await page
        .locator(box)
        .first()
        .evaluate((input) => {
          const style = getComputedStyle(input),
            tick = getComputedStyle(input, "::before");
          return {
            system: style.appearance,
            drawn: tick.content,
            corner: style.borderTopLeftRadius,
            seen: window.contrast(tick.borderLeftColor, style.backgroundColor),
          };
        });
      assert.deepEqual(
        [mark.system, mark.drawn, mark.corner],
        ["none", '""', "6px"],
        `${opener}, ${appearance}`,
      );
      ok(mark.seen >= 4.5, `the tick is seen: ${opener}, ${appearance}`);
      await page.keyboard.press("Tab");
      await page.locator(box).first().focus();
      assert.equal(
        await page.evaluate(
          () => getComputedStyle(document.activeElement).outlineStyle,
        ),
        "solid",
      );
      const ticked = () => page.locator(box.replace(":checked", "")),
        count = () =>
          ticked().evaluateAll(
            (all) => all.filter((input) => input.checked).length,
          ),
        before = await count();
      await page.keyboard.press("Space");
      assert.equal(await count(), before - 1, `Space clears it: ${opener}`);
      await page.keyboard.press("Escape");
      const drop = page.locator("#unsaved-changes .button-danger");
      if (await drop.isVisible()) await drop.click();
    }
  }
  assert.deepEqual(
    await page
      .locator('input[type="checkbox"]')
      .evaluateAll((all) =>
        all
          .filter((input) => getComputedStyle(input).appearance !== "none")
          .map((input) => input.id || input.closest("label")?.textContent),
      ),
    [],
  );

  // A frame of the keyboard is not cut by its row, a name answers the mouse
  // and keeps the corner of its first letter.
  const frame = (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((item) => {
        item.focus();
        const style = getComputedStyle(item);
        return parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth);
      });
  await go(page, "thoughts");
  await page.keyboard.press("Tab");
  ok((await frame(".thought-feed-note")) <= 0, "the frame of a thought");
  await go(page, "home");
  await page.keyboard.press("Tab");
  ok((await frame("#task-list .task-check")) <= 0, "the frame of a tick");
  await go(page, "archive");
  await page.getByRole("button", { name: /^Архив$/ }).click();
  const name = page.locator(".completed-row .project-item-name").first(),
    look = () =>
      name.evaluate((item) => {
        const { color, borderTopLeftRadius } = getComputedStyle(item);
        return [color, borderTopLeftRadius];
      }),
    [calm, corner] = await look();
  assert.equal(corner, "0px");
  await name.hover();
  assert.notEqual((await look())[0], calm, "a name answers the mouse");

  // The timer, the arrow and the menu of a workout stand on one line.
  const phone = await open(360, 780, true);
  for (const [view, where] of [
    [page, "mouse"],
    [phone, "touch"],
  ]) {
    await go(view, "life");
    await press(view, '#life-overview [data-life-tab="training"]');
    const row = view.locator(".training-workout-row").first();
    for (const state of ["folded", "unfolded"]) {
      const middles = await row.evaluate((row) =>
        [".training-timer-icon", "summary > svg", ":scope > button:last-child"]
          .map((part) => row.querySelector(part).getBoundingClientRect())
          .map((box) => box.top + box.height / 2),
      );
      ok(
        Math.max(...middles) - Math.min(...middles) <= 1,
        `${where}, ${state}: ${middles}`,
      );
      await row.locator("summary").click({ position: { x: 20, y: 8 } });
    }
  }

  // The clock is never under the button beside it, also with enlarged text.
  await go(phone, "home");
  for (const [width, scale] of [
    [320, 1],
    [360, 1],
    [760, 1],
    [360, 1.3],
  ]) {
    await phone.setViewportSize({ width, height: 780 });
    const room = await phone.evaluate((scale) => {
      const clock = document.querySelector("#local-time"),
        button = document.querySelector("#home-sleep-prompt"),
        card = document.querySelector(".time-card").getBoundingClientRect(),
        text = document.createRange();
      button.hidden = false;
      clock.textContent = "20:48";
      clock.style.fontSize = "";
      clock.style.fontSize =
        parseFloat(getComputedStyle(clock).fontSize) * scale + "px";
      text.selectNodeContents(clock);
      const box = text.getBoundingClientRect(),
        moon = button.getBoundingClientRect();
      return [
        moon.left - box.right,
        card.right - moon.right,
        box.left - card.left,
      ];
    }, scale);
    ok(
      room.every((space) => space >= 0),
      `the clock at ${width} px, text × ${scale}: ${room}`,
    );
  }

  // "Busy time" shares the line with the buttons; enlarged it moves above them.
  await phone.setViewportSize({ width: 360, height: 780 });
  await press(phone, "#week-toggle");
  for (const scale of [1, 1.3]) {
    const row = await phone.evaluate((scale) => {
      const caption = document.querySelector("#range-caption"),
        buttons = [
          ...document.querySelectorAll(".calendar-tools button"),
        ].filter((button) => button.checkVisibility());
      for (const item of [caption, ...buttons])
        item.style.fontSize =
          parseFloat(getComputedStyle(item).fontSize) * scale + "px";
      const text = document.createRange();
      text.selectNodeContents(caption);
      const words = text.getBoundingClientRect(),
        boxes = buttons.map((button) => button.getBoundingClientRect());
      return {
        text: caption.textContent,
        lines: new Set(
          boxes.map((box) => Math.round((box.top + box.bottom) / 2)),
        ).size,
        beside: boxes.every((box) => box.top < words.bottom),
        covered: boxes.some(
          (box) =>
            box.left < words.right &&
            box.right > words.left &&
            box.top < words.bottom &&
            box.bottom > words.top,
        ),
      };
    }, scale);
    assert.equal(row.text, "Занятое время");
    assert.equal(row.covered, false, `text × ${scale}`);
    if (scale === 1) assert.deepEqual([row.lines, row.beside], [1, true]);
  }
  // Cards of accounts: two in a line on a phone, one when the text is enlarged.
  assert.deepEqual(
    await phone.evaluate(() =>
      [16, 20.8].map((size) => {
        const list = document.createElement("div");
        list.className = "finance-payment-options";
        list.style.cssText = `width: 296px; font-size: ${size}px`;
        document.querySelector("#life-os-workspace").append(list);
        const { gridTemplateColumns } = getComputedStyle(list);
        list.append(document.createElement("i"), document.createElement("i"));
        const columns = gridTemplateColumns.split(" ").length;
        list.remove();
        return columns;
      }),
    ),
    [2, 1],
  );

  // 44 px for a finger: the cross of every window and the marks of the scales.
  await phone.setViewportSize({ width: 320, height: 640 });
  const crosses = await phone.evaluate(() =>
    [...document.querySelectorAll(".overlay")].flatMap((overlay) => {
      const { hidden } = overlay;
      overlay.hidden = false;
      const head = overlay.querySelector(".dialog-head"),
        cross = head?.querySelector(":scope > :is(.close, .db-icon)");
      if (!cross?.checkVisibility()) {
        overlay.hidden = hidden;
        return [];
      }
      const box = cross.getBoundingClientRect(),
        height = head.getBoundingClientRect().height;
      cross.style.cssText = "min-height: 0; margin-block: 0";
      const plain = head.getBoundingClientRect().height;
      cross.style.cssText = "";
      overlay.hidden = hidden;
      return [
        {
          id: overlay.id,
          size: Math.min(box.width, box.height),
          taller: height - plain,
        },
      ];
    }),
  );
  ok(crosses.length > 20, `windows found: ${crosses.length}`);
  for (const { id, size, taller } of crosses)
    ok(size >= 44 && taller <= 0.5, `${id}: ${size} px, taller by ${taller}`);
  await go(phone, "home");
  await phone.locator("#state-open").tap();
  const state = await phone
    .locator("#state-dialog .dialog")
    .evaluate((box) => ({
      hidden: box.scrollHeight - box.clientHeight,
      marks: [...box.querySelectorAll(".score-choice")].map((mark) => {
        const { left, top, width, height } = mark.getBoundingClientRect();
        return { left, top, size: Math.min(width, height) };
      }),
    }));
  ok(state.hidden <= 0, `the window needs scrolling: ${state.hidden}`);
  assert.equal(state.marks.length, 15);
  ok(state.marks.every((mark) => mark.size >= 44));
  await phone.touchscreen.tap(state.marks[3].left + 3, state.marks[3].top + 3);
  assert.equal(
    await phone.locator('input[name="mood"]:checked').inputValue(),
    "4",
  );

  // The arrow of a fold does not touch the first letter. Chromium shrinks the gap
  // on a really dense screen, an emulated one does not show it.
  const dense = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ["--force-device-scale-factor=2.5"],
  });
  try {
    const page = await open(360, 780, true, dense);
    await go(page, "life");
    await page.locator('[data-life-tab="food"]:visible').first().click();
    const folds = await page.evaluate(() =>
      [...document.querySelectorAll("#life-os-workspace summary")]
        .filter(
          (row) =>
            row.checkVisibility() &&
            getComputedStyle(row).display === "list-item",
        )
        .map((row) => {
          const text = document.createTreeWalker(row, NodeFilter.SHOW_TEXT);
          while (text.nextNode() && !text.currentNode.data.trim());
          const letter = document.createRange(),
            at = text.currentNode.data.search(/\S/),
            { fontSize, paddingLeft } = getComputedStyle(row);
          letter.setStart(text.currentNode, at);
          letter.setEnd(text.currentNode, at + 1);
          return {
            text: row.textContent.trim(),
            start:
              (letter.getBoundingClientRect().left -
                row.getBoundingClientRect().left -
                parseFloat(paddingLeft)) /
              parseFloat(fontSize),
          };
        }),
    );
    ok(folds.length > 0, "folds found");
    // The arrow itself takes two thirds of a letter.
    for (const { text, start } of folds)
      ok(start > 0.95, `«${text}» starts at ${start.toFixed(2)} em`);
  } finally {
    await dense.close();
  }

  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ passed: true, checks }));
} finally {
  await browser.close();
}

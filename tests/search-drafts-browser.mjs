// Search, quick add, the database, thoughts and stages of a project: what is
// typed is found, read as it was meant and never dropped without a question.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const url =
    (process.env.UI_TEST_URL || "http://127.0.0.1:5180") +
    "/tests/browser-harness.html",
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  }),
  failures = [];
let checks = 0;
const equal = (actual, expected, message) => {
  checks++;
  try {
    assert.deepEqual(actual, expected);
  } catch {
    failures.push(
      `${message}: ${JSON.stringify(actual)} instead of ${JSON.stringify(expected)}`,
    );
  }
};
const step = async (name, run) => {
  try {
    await run();
  } catch (error) {
    failures.push(
      name + ": " + error.message.split("\n").slice(0, 3).join(" "),
    );
  }
};

async function open(phone) {
  const context = await browser.newContext({
      viewport: phone
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
      hasTouch: phone,
      reducedMotion: "reduce",
    }),
    page = await context.newPage(),
    errors = [];
  page.setDefaultTimeout(4000);
  page.on("pageerror", (error) => errors.push(error.message));
  await page.clock.install({ time: new Date("2026-12-25T12:00:00") });
  await page.goto(url + (phone ? "?mobile=1" : ""));
  await page.waitForFunction(() => !!window.testRuntime);
  await page.evaluate(() => {
    const next = JSON.parse(JSON.stringify(window.testRuntime.snapshot())),
      data = next.data,
      status = (id, label, phase) => ({ id, label, phase }),
      base = [
        status("planned", "Хочу", "planned"),
        status("active", "Смотрю", "active"),
        status("done", "Просмотрено", "done"),
      ];
    data.nextId = 1000;
    data.archiveCategories = ["Фильмы", "Книги"];
    data.uiPreferences.databaseCollections = [
      {
        name: "Фильмы",
        kind: "film",
        ratingEnabled: true,
        ratingMax: 10,
        statuses: [...base, status("status-7", "Жду выхода", "planned")],
        genres: ["Притча", "Драма"],
      },
      {
        name: "Книги",
        kind: "book",
        ratingEnabled: true,
        ratingMax: 5,
        statuses: base,
        genres: [],
      },
    ];
    data.archiveItems = [
      {
        id: 110,
        name: "Зеркало",
        category: "Фильмы",
        creator: "Андрей Тарковский",
        genres: ["Притча"],
        kind: "film",
        date: window.testDay,
        status: "status-7",
        statusPhase: "planned",
        rating: 7.5,
        ratingMax: 10,
        review: "",
      },
    ];
    data.tasks.push({
      ...data.tasks[0],
      id: 120,
      title: "Купить ёлочные игрушки",
    });
    data.tasks.push({
      ...data.tasks[0],
      id: 121,
      title: "Позвонить в банк",
      context: "Задачи без проекта",
      projectId: null,
    });
    data.thoughts.push({
      ...data.thoughts[0],
      id: 122,
      title: "",
      body: "Счёт за свет",
      date: "2025-11-03",
    });
    data.foodLogs = [
      { id: 130, date: window.testDay, name: "Суп", calories: 200 },
    ];
    window.testRuntime.applyRemote(next);
  });
  const say = page.locator("#unsaved-changes"),
    ui = {
      page,
      errors,
      data: async () =>
        (await page.evaluate(() => window.testRuntime.snapshot())).data,
      nav: async (name) => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.locator(`[data-page="${name}"]:visible`).first().click();
      },
      asks: async () => {
        await page.waitForTimeout(60);
        return say.isVisible();
      },
      keep: () => say.locator(".button-primary").click(),
      drop: () => say.locator(".button-danger").click(),
      windows: () =>
        page.evaluate(() =>
          [...document.querySelectorAll(".overlay")]
            .filter((node) => !node.hidden && node.id !== "unsaved-changes")
            .map((node) => node.id),
        ),
      choose: (selector, value) =>
        page
          .locator(selector)
          .first()
          .evaluate((select, value) => {
            select.value = value;
            if (select.value !== value) throw Error("no option " + value);
            select.dispatchEvent(new Event("change", { bubbles: true }));
          }, value),
    };
  return ui;
}
/** Every way out of a window: at once when nothing changed, or a question. */
async function closes(ui, name, id, show, change, ways) {
  const { page } = ui,
    leave = {
      cross: () =>
        page
          .locator(`#${id} :is(.close, .dialog-head [aria-label="Закрыть"])`)
          .first()
          .click(),
      escape: () => page.keyboard.press("Escape"),
      back: () =>
        page.evaluate(() =>
          window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
        ),
      outside: async () => {
        assert.equal(
          await page.evaluate(() => document.elementFromPoint(4, 4)?.id),
          id,
          "nothing to tap outside",
        );
        await page.mouse.click(4, 4);
      },
    };
  for (const way of ways)
    await step(`${name}, ${way}`, async () => {
      await show();
      equal(await ui.windows(), [id], `${name} opens`);
      await leave[way]();
      equal(
        [await ui.asks(), await ui.windows()],
        [false, []],
        `${name}, untouched, ${way} closes at once`,
      );
      await show();
      await change();
      await leave[way]();
      equal(await ui.asks(), true, `${name}, changed, ${way} asks`);
      await ui.keep();
      equal(await ui.windows(), [id], `${name} stays after "keep"`);
      await leave[way]();
      equal(await ui.asks(), true, `${name}, ${way} asks again`);
      await ui.drop();
      equal(await ui.windows(), [], `${name} closes after "drop"`);
    });
}
const stageName =
    '#project-workflow-dialog .workflow-group:has(h3:text("Этапы")) input[aria-label="Название"]',
  windows = (ui) => {
    const { page } = ui;
    return {
      stages: [
        "project-workflow-dialog",
        () => page.locator("#project-workflow-open").click(),
        () =>
          page
            .locator('#project-workflow-dialog [aria-label="Ниже"]')
            .first()
            .click(),
      ],
      references: [
        "db-reference-dialog",
        () => page.getByText("Из базы данных", { exact: true }).first().click(),
        () => page.locator(".db-reference-option input").first().click(),
      ],
      collection: [
        "archive-category-dialog",
        () => page.locator("#archive-category-title").click(),
        () =>
          page.locator("#archive-category-form").getByText("+ Статус").click(),
      ],
    };
  };

try {
  const ui = await open(false),
    { page } = ui,
    field = page.locator('#search-dialog input[type="search"]'),
    results = page.locator(".search-result"),
    find = async (query) => {
      if (!(await field.isVisible())) await page.keyboard.press("Control+k");
      await field.fill(query);
      await page.waitForTimeout(350);
      return results.evaluateAll((nodes) =>
        nodes.map((node) => [
          node.querySelector("strong").textContent,
          [...node.querySelectorAll("mark")].map((mark) => mark.textContent),
        ]),
      );
    };
  await step("search", async () => {
    for (const query of ["елочные", "ёлочные"])
      equal(
        await find(query),
        [["Купить ёлочные игрушки", ["ёлочные"]]],
        query,
      );
    equal(await find("тарковский"), [["Зеркало", ["Тарковский"]]], "author");
    equal(await find("притча"), [["Зеркало", ["Притча"]]], "genre");
    equal(
      (await find("без проекта")).map(([title]) => title),
      ["Задачи без проекта"],
      "a task without a project is not found by the service name",
    );
    equal(
      (await find("счет")).flatMap(([, marks]) => marks),
      ["Счёт"],
      "a thought",
    );
    await page.keyboard.press("Escape");
    if (await field.isVisible()) await page.keyboard.press("Escape");
  });
  await step("quick Enter", async () => {
    // The list still shows the results of the first letters.
    await page.keyboard.press("Control+k");
    await field.fill("Без");
    await page.waitForTimeout(350);
    await field.evaluate((input) => {
      input.value = "Мысль";
      input.dispatchEvent(new InputEvent("input", { bubbles: true }));
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    await page.waitForTimeout(200);
    equal(
      [
        await ui.windows(),
        await page
          .locator("#thought-feed-panel, .thought-feed-reading")
          .count(),
      ],
      [[], 1],
      "Enter opens what is typed by now",
    );
  });
  await step("quick add", async () => {
    await ui.nav("projects");
    await page.locator("#project-task-add").click();
    const hint = async (text) => {
      await page.locator("#capture-text").fill(text);
      await page.waitForTimeout(120);
      return (await page.locator(".natural-proposal").innerText()).replace(
        /\s+/g,
        " ",
      );
    };
    assert.match(await hint("Поздравить маму 08.01"), /8 янв[^,]*2027/);
    checks++;
    const near = await hint("Созвон завтра в 7 вечера");
    assert.match(near, /19:00/);
    assert.doesNotMatch(near, /2026/);
    checks++;
    equal(
      await page.locator("#capture-text").inputValue(),
      "Созвон завтра в 7 вечера",
      "the text stays as typed",
    );
    await page.keyboard.press("Control+k");
    equal(
      [await ui.asks(), await field.isVisible()],
      [true, false],
      "search asks before it drops a filled window",
    );
    await ui.keep();
    equal(
      await page.locator("#capture-text").inputValue(),
      "Созвон завтра в 7 вечера",
      "the filled window is kept",
    );
    await page.locator("#capture-text").fill("");
    await page.keyboard.press("Control+k");
    equal(
      [await ui.asks(), await field.isVisible()],
      [false, true],
      "an empty window gives way at once",
    );
    await page.keyboard.press("Escape");
  });
  const list = windows(ui),
    ways = ["cross", "escape", "outside"];
  await ui.nav("projects");
  await closes(ui, "Stages", ...list.stages, ways);
  await step("stages, Enter", async () => {
    await list.stages[1]();
    const name = page.locator(stageName).nth(1);
    await name.fill("");
    await name.press("Enter");
    equal(
      await ui.windows(),
      ["project-workflow-dialog"],
      "a stage without a name is not saved",
    );
    await name.fill("Делаю");
    await name.press("Enter");
    await page.waitForTimeout(150);
    equal(await ui.windows(), [], "Enter saves the stages");
    equal(
      await page
        .locator(".project-status-badge", { hasText: "Делаю" })
        .first()
        .isVisible(),
      true,
      "the board shows the new name",
    );
  });
  await step("references", async () => {
    await page
      .locator("#project-section-tabs button", { hasText: "Файлы" })
      .click();
  });
  await closes(ui, "References", ...list.references, ways);
  await ui.nav("archive");
  await closes(ui, "Collection", ...list.collection, ways);
  await step("collection, Enter", async () => {
    await list.collection[1]();
    const label = page.locator("#collection-status-rows input").first();
    await label.fill("Хочу посмотреть");
    await label.press("Enter");
    await page.waitForTimeout(150);
    equal(
      [
        await ui.windows(),
        (await ui.data()).uiPreferences.databaseCollections[0].statuses[0]
          .label,
      ],
      [[], "Хочу посмотреть"],
      "Enter saves the collection",
    );
  });
  await step("empty genre", async () => {
    await ui.choose("#db-genre-filter", "Драма");
    assert.match(
      await page.locator("#archive-items").innerText(),
      /Ничего не найдено/,
    );
    checks++;
    await ui.choose("#db-genre-filter", "");
  });
  const rating = async (value) => {
    const slider = page.locator('#archive-item-form [role="slider"]');
    if (value) await slider.press(value);
    return slider.getAttribute("aria-valuetext");
  };
  await step("status and rating of an entry", async () => {
    await page.getByRole("button", { name: "Изменить: Зеркало" }).click();
    const status = page.locator("#db-item-status"),
      look = async () => [await status.inputValue(), await rating()];
    equal(await look(), ["status-7", "7,5 / 10".replace(",", ".")], "opened");
    await ui.choose("#archive-item-collection", "Книги");
    equal(await look(), ["planned", "4 / 5"], "in the other collection");
    await ui.choose("#archive-item-collection", "Фильмы");
    equal(await look(), ["status-7", "7.5 / 10"], "back again");
    await ui.choose("#archive-item-collection", "Книги");
    await rating("ArrowLeft");
    await ui.choose("#db-item-status", "done");
    await ui.choose("#archive-item-collection", "Фильмы");
    equal(await look(), ["done", "7 / 10"], "changed in between");
    await page
      .locator("#archive-item-form details")
      .evaluateAll((nodes) => nodes.forEach((node) => (node.open = true)));
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      page.locator("#db-file-add").click(),
    ]);
    await chooser.setFiles({
      name: "д".repeat(190) + ".pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4"),
    });
    await page.waitForTimeout(200);
    await page.locator('#archive-item-form [type="submit"]').click();
    await page.waitForTimeout(200);
    const [item] = (await ui.data()).archiveItems;
    equal(
      [item.category, item.status, item.rating, item.ratingMax],
      ["Фильмы", "done", 7, 10],
      "saved entry",
    );
    equal(
      item.attachments?.map(({ name }) => [name.length, name.slice(-5)]),
      [[180, "д.pdf"]],
      "attached file",
    );
  });
  await step("move of all displayed", async () => {
    await ui.nav("archive");
    await page.locator("#db-select-toggle").click();
    await ui.choose("#db-move-collection", "Книги");
    await page.getByText("Все показанные", { exact: true }).click();
    equal(
      await page.locator("#db-move-collection").inputValue(),
      "Книги",
      "the chosen collection stays",
    );
    await page.locator("#db-batch-move").click();
    await page.waitForTimeout(150);
    equal((await ui.data()).archiveItems[0].category, "Книги", "moved entry");
  });
  await step("thoughts", async () => {
    await ui.nav("thoughts");
    const capture = page.locator("#thought-feed-capture"),
      note = (text) => page.locator(".thought-feed-note", { hasText: text }),
      editor = page.locator("#thought-feed-editor"),
      notice = page.locator(".global-notice", { hasText: "10 000 знаков" }),
      bold = page.locator('[data-format="bold"]');
    await page.locator("#thought-feed-search").fill("счет");
    await page.waitForTimeout(250);
    equal(await page.locator(".thought-feed-note").count(), 1, "«счет»");
    assert.match(await note("Счёт").innerText(), /2025/);
    checks++;
    await page.locator("#thought-feed-search").fill("");
    await capture.fill("Первая\n- пункт\n\nТретья");
    await capture.press("Control+Enter");
    await note("Первая").click();
    await page.locator('[data-thought-action="edit"]').click();
    await editor.press("Control+a");
    await bold.click();
    equal(
      await editor.inputValue(),
      "**Первая**\n- **пункт**\n\n**Третья**",
      "bold on several lines",
    );
    await bold.click();
    equal(await editor.inputValue(), "Первая\n- пункт\n\nТретья", "bold off");
    await editor.press("Control+End");
    await page.keyboard.insertText("я".repeat(200));
    equal(await notice.count(), 0, "a text that fits needs no notice");
    await page.keyboard.insertText("я".repeat(10000));
    equal(
      [(await editor.inputValue()).length, await notice.count()],
      [10000, 1],
      "a text that does not fit",
    );
    await page.locator('[data-thought-action="close"]').click();
  });
  const metadata = async (page) => {
      await page.locator('[data-thought-action="menu"]').click();
      await page.locator('[data-thought-action="metadata"]').click();
    },
    topic = (page) => page.locator("#thought-feed-edit-topic"),
    panel = async (ui, name, leave, opened) => {
      const { page } = ui;
      await step(`thought panel, ${name}`, async () => {
        await opened();
        await metadata(page);
        await leave();
        equal(
          [await ui.asks(), await topic(page).count()],
          [false, 0],
          `an untouched panel, ${name}`,
        );
        await opened();
        await metadata(page);
        await topic(page).fill("Дом");
        await leave();
        equal(await ui.asks(), true, `a changed panel, ${name}, asks`);
        await ui.keep();
        equal(await topic(page).inputValue(), "Дом", `${name}: kept`);
        await leave();
        await ui.asks();
        await ui.drop();
        equal(await topic(page).count(), 0, `${name}: dropped`);
      });
    },
    openNote = async (page, text) => {
      if (await page.locator('[data-thought-action="menu"]').isVisible())
        return;
      await page.locator(".thought-feed-note", { hasText: text }).click();
    };
  await panel(
    ui,
    "Escape",
    () => page.keyboard.press("Escape"),
    () => openNote(page, "Тест сохранения"),
  );
  await panel(
    ui,
    "×",
    () => page.locator('[data-thought-action="close"]').click(),
    () => openNote(page, "Тест сохранения"),
  );
  await panel(
    ui,
    "another thought",
    () => page.locator(".thought-feed-note", { hasText: "Счёт" }).click(),
    async () => {
      if (await page.locator('[data-thought-action="close"]').isVisible())
        await page.locator('[data-thought-action="close"]').click();
      await openNote(page, "Тест сохранения");
    },
  );
  await step("thought panel, Enter", async () => {
    await openNote(page, "Тест сохранения");
    await metadata(page);
    await topic(page).fill("Дом");
    await topic(page).press("Enter");
    await page.waitForTimeout(150);
    equal(
      [
        await topic(page).count(),
        (await ui.data()).thoughts.filter((item) => item.topic === "Дом")
          .length,
      ],
      [0, 1],
      "Enter saves the topic",
    );
  });
  await step("project from a thought", async () => {
    const names = async () =>
      (await ui.data()).projects
        .filter((project) => !project.system)
        .map((project) => project.name);
    await page.locator(".thought-convert summary").click();
    await page.locator('[data-thought-action="project"]').click();
    for (const name of ["Личное", "Задачи без проекта"]) {
      await page.locator("#thought-feed-target-title").fill(name);
      await page.locator('[data-thought-action="submit-panel"]').click();
      assert.match(
        await page.locator("#thought-feed-error").innerText(),
        /задачи без проекта/,
      );
      checks++;
    }
    equal(await names(), ["Проверка"], "no such project is made");
    await page.locator("#thought-feed-target-title").fill("Личные дела");
    await page.locator('[data-thought-action="submit-panel"]').click();
    await page.waitForTimeout(150);
    equal(
      await names(),
      ["Проверка", "Личные дела"],
      "an ordinary name is accepted",
    );
  });
  await step("food form", async () => {
    await ui.nav("life");
    await page
      .locator("[data-life-tab], [data-life-section]", { hasText: "Питание" })
      .first()
      .click();
    await page
      .locator("#food-log .food-log-copy")
      .first()
      .evaluate((node) => node.click());
    await ui.choose("#food-edit-date", "2026-12-24");
    await page.locator('#food-edit-dialog [type="submit"]').click();
    await page.waitForTimeout(150);
    equal(
      await page.evaluate(() =>
        ["#food-day", "#food-date"].map(
          (id) => document.querySelector(id).value,
        ),
      ),
      ["2026-12-24", "2026-12-24"],
      "the form follows the day a dish was moved to",
    );
  });
  equal(ui.errors, [], "page errors");
  await page.context().close();

  const phone = await open(true),
    small = windows(phone),
    touch = ["cross", "back", "outside"];
  await phone.nav("projects");
  await closes(phone, "Stages on a phone", ...small.stages, touch);
  await step("materials on a phone", async () => {
    await phone.page
      .locator("#project-section-tabs button", { hasText: "Файлы" })
      .click();
  });
  await closes(phone, "References on a phone", ...small.references, touch);
  await phone.nav("archive");
  await closes(phone, "Collection on a phone", ...small.collection, touch);
  await phone.nav("thoughts");
  await panel(
    phone,
    "Back on a phone",
    () =>
      phone.page.evaluate(() =>
        window.dispatchEvent(new Event("life-os:back", { cancelable: true })),
      ),
    () => openNote(phone.page, "Тест сохранения"),
  );
  equal(phone.errors, [], "page errors on a phone");
} catch (error) {
  failures.push(error.message.split("\n").slice(0, 3).join(" "));
} finally {
  await browser.close();
}
assert.deepEqual(failures, [], failures.join("\n"));
console.log(`Search, drafts and quick add: ${checks} checks passed`);

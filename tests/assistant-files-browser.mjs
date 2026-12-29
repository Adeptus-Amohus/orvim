import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import { docx, xlsx } from "./zip-fixture.mjs";

// Files in the conversation: what the assistant receives, what is offered, and
// what stays after the changes are applied and undone.
const out = process.env.PROJECT_QA_DIR || ".artifacts/chat-files",
  port = process.env.PORT || 5180;
fs.mkdirSync(out, { recursive: true });
// The installed app shows pictures only from the sources in its policy. Without
// it here, a picture that never opens in the app would still pass this test.
const policy = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"))
  .app.security.csp;
const packaged =
  /img-src [^;]+/.exec(policy)[0] + "; worker-src 'self'; object-src 'none'";
const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
  }),
  errors = [];
const paper = await browser.newPage();
await paper.setContent(`<h2>АО «Банк» Выписка по карте *1234</h2>
<p>Карта 4400 4301 2345 1234 за период с 01.11.26 по 30.11.26</p>
<p>Доступно на 01.11.26: 1 000,00 ₸ &nbsp; Доступно на 30.11.26: 1 700,00 ₸</p>
<table width="600"><tr><td>07.11.26<td>- 150,00 ₸<td>Покупка<td>Magnum</tr>
<tr><td>05.11.26<td>- 1 500,00 ₸<td>Покупка<td>Аптека</tr>
<tr><td>05.11.26<td>+ 2 350,00 ₸<td>Пополнение<td>Зарплата</tr></table>`);
const statement = await paper.pdf();
await paper.setContent(
  `<body style="margin:0;background:#1565c0"><h1 style="color:#fff">DUNE</h1>`,
);
const poster = await paper.screenshot(),
  scanHtml = `<img style="width:100%" src="data:image/png;base64,${poster.toString("base64")}">`;
await paper.setContent(scanHtml);
const scan = await paper.pdf();
await paper.close();
const file = (name, buffer) => ({
  name,
  buffer: Buffer.from(buffer),
  mimeType: "application/octet-stream",
});
const change = (collection, data, id = null) => ({
  operation: "upsert",
  collection,
  id,
  data: JSON.stringify(data),
});
const spent = (date, amount, type = "expense") =>
  change("financeLogs", {
    date,
    type,
    amount,
    currency: "KZT",
    category: "Другое",
    note: "Magnum",
    accountKey: "new-1",
  });
const bank = {
  message: "Выписка за ноябрь, 3 операции.",
  changes: [
    change("financeAccounts", {
      key: "new-1",
      name: "Банк *1234",
      currency: "KZT",
      from: "2026-11-01",
      opening: 1000,
      closing: 1700,
    }),
    spent("2026-11-07", 150),
    spent("2026-11-05", 1500),
    spent("2026-11-05", 2350, "income"),
  ],
};
try {
  for (const [phone, language] of [
    [false, "ru"],
    [true, "en"],
  ]) {
    const context = await browser.newContext({
        viewport: phone
          ? { width: 360, height: 740 }
          : { width: 1280, height: 860 },
        hasTouch: phone,
        isMobile: phone,
      }),
      page = await context.newPage(),
      say = (ru, en) => (language === "en" ? en : ru);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("**/tests/browser-harness.html*", async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          "content-security-policy": packaged,
        },
      });
    });
    await page.goto(`http://127.0.0.1:${port}/tests/browser-harness.html`);
    await page.waitForFunction(() => Boolean(window.testRuntime));
    await page.evaluate((language) => {
      const next = structuredClone(window.testRuntime.snapshot());
      Object.assign(next.data, {
        languageMode: language,
        activePage: "home",
        archiveCategories: ["Фильмы"],
        archiveItems: [
          {
            id: 7,
            name: "Дюна",
            category: "Фильмы",
            date: "2026-12-01",
            rating: null,
            review: "Секретный отзыв",
          },
        ],
        projects: [
          { id: 5, name: "Ремонт", description: "", focus: "", tone: "pine" },
        ],
        financeLogs: [],
        nextId: 1000,
      });
      next.data.uiPreferences.financeAccounts = [];
      Object.assign(next.data.connectionSettings, {
        aiProvider: "openai",
        aiModel: "test-model",
      });
      window.testRuntime.applyRemote(next);
    }, language);
    await page.evaluate(() => document.querySelector(".ai-open").click());
    const attach = async (files) => {
        const chooser = page.waitForEvent("filechooser");
        await page.locator("#ai-attach").click();
        await (await chooser).setFiles(files);
      },
      send = async (text, answer) => {
        await page.evaluate((answer) => (window.testAnswer = answer), answer);
        await page.locator("#ai-prompt").fill(text);
        await page.locator("#ai-send").click();
        await page.waitForFunction(
          () => document.querySelector("#ai-send").type === "submit",
          null,
          { timeout: 30000 },
        );
        return page.evaluate(() =>
          window.testRequests
            .filter((row) => row.operation === "assistant")
            .at(-1),
        );
      },
      data = () => page.evaluate(() => window.testRuntime.snapshot()),
      apply = async () => {
        await page.locator("#ai-changes .button-primary").click();
        await page.waitForFunction(() =>
          /Изменения сохранены|Changes saved/.test(
            document.querySelector("#ai-status").textContent,
          ),
        );
      };
    // A program is refused, a document stays.
    await attach([file("setup.exe", "MZ"), file("выписка.pdf", statement)]);
    await page.waitForFunction(
      () => document.querySelectorAll(".ai-file-chip").length === 1,
    );
    assert.match(
      await page.locator("#ai-files-note").textContent(),
      say(/setup\.exe: Программы/, /setup\.exe: Programs/),
    );
    assert.equal(await page.locator(".ai-file-chip svg").count(), 1);
    await page.screenshot({ path: `${out}/attached-${language}.png` });

    let request = await send("Запиши траты", bank);
    assert.equal(request.files.length, 1);
    const text = request.files[0].text;
    assert.match(text, /07\.11\.26 \| - 150,00 ₸ \| Покупка \| Magnum/);
    assert.match(text, /Карта •1234/);
    assert.deepEqual(request.context.projects[0], { id: 5, name: "Ремонт" });
    assert.equal(request.context.archiveItems, undefined, "only for pictures");
    const panel = page.locator("#ai-changes");
    assert.equal(await panel.locator("input:checked").count(), 4);
    assert.match(
      await panel.textContent(),
      say(/остаток сходится с выпиской/, /balance matches the statement/),
    );
    await page.evaluate(() =>
      document.querySelector(".ai-proposal-status").scrollIntoView(),
    );
    await page.screenshot({ path: `${out}/statement-${language}.png` });
    // Without the income there is not enough money: said, not applied.
    await panel.locator('[data-ai-change="3"]').click();
    assert.match(
      await panel.locator(".ai-proposal-summary").textContent(),
      say(/Недостаточно средств/, /Not enough|Insufficient/i),
    );
    assert.equal(
      await panel.locator(".button-primary").isDisabled(),
      true,
      "nothing to apply",
    );
    await panel.locator('[data-ai-change="3"]').click();
    await apply();
    let now = await data();
    assert.equal(now.data.financeLogs.length, 4, "the opening balance too");
    assert.equal(now.data.uiPreferences.financeAccounts[0].from, "2026-11-01");
    assert.equal(await page.locator(".ai-file-chip").count(), 0);
    assert.deepEqual(await page.evaluate(() => window.testDiscarded), [
      "выписка.pdf",
    ]);

    // The same statement once more: everything is known, nothing is doubled.
    await attach([file("выписка.pdf", statement)]);
    await send("Запиши траты", bank);
    assert.equal(await panel.locator("input:checked").count(), 1);
    assert.equal(await panel.locator(".ai-change-repeated").count(), 3);
    await page.evaluate(() =>
      document.querySelector(".ai-proposal-status").scrollIntoView(),
    );
    await page.screenshot({ path: `${out}/again-${language}.png` });
    await apply();
    assert.equal((await data()).data.financeLogs.length, 4);

    // Papers and posters in one message.
    await attach([
      file("Договор.docx", docx(["Договор подряда на ремонт"])),
      file("Смета.xlsx", xlsx()),
      file("дюна.png", poster),
      file("скан.pdf", scan),
    ]);
    request = await send("Разложи", {
      message: "Готово",
      changes: [
        change("projectFiles", { file: "f3", project: "Ремонт" }),
        change("projectFiles", {
          file: "f4",
          project: "Ремонт",
          title: "Смета на плитку",
        }),
        change("archiveItems", { coverFile: "f5" }, 7),
      ],
    });
    assert.deepEqual(
      request.files.map(({ id, text, images }) => [
        id,
        Boolean(text),
        images?.length || 0,
      ]),
      [
        ["f3", true, 0],
        ["f4", true, 0],
        ["f5", false, 1],
        ["f6", false, 1],
      ],
    );
    assert.match(request.files[1].text, /Плитка \| 2026-12-01 \| 12500\.5/);
    assert.deepEqual(request.context.archiveItems, [
      { id: 7, name: "Дюна", category: "Фильмы", hasCover: false },
    ]);
    await panel.locator(".ai-cover-preview").waitFor();
    await page.evaluate(() =>
      document.querySelector(".ai-proposal-status").scrollIntoView(),
    );
    await page.screenshot({ path: `${out}/papers-${language}.png` });
    await apply();
    now = await data();
    assert.equal(now.covers.length, 1);
    assert.equal(now.data.projects[0].materialIds.length, 2);
    assert.equal(now.data.archiveItems[1].attachments[0].name, "Договор.docx");
    await page
      .locator("#ai-changes .text-button", {
        hasText: say("Отменить изменения ИИ", "Undo AI changes"),
      })
      .click();
    await page.waitForFunction(
      () => window.testRuntime.snapshot().covers.length === 0,
    );
    now = await data();
    assert.equal(now.data.archiveItems.length, 1);
    assert.equal(now.data.financeLogs.length, 4);
    // Files also come dropped and pasted; a photo of an unread kind says what
    // to do, and the ones already sent are not sent on quietly.
    const give = (kind, name, content) =>
        page.evaluate(
          ([kind, name, content]) => {
            const files = new DataTransfer();
            files.items.add(new File([content], name));
            document.querySelector("#ai-prompt").dispatchEvent(
              kind === "paste"
                ? new ClipboardEvent("paste", {
                    clipboardData: files,
                    bubbles: true,
                    cancelable: true,
                  })
                : new DragEvent("drop", {
                    dataTransfer: files,
                    bubbles: true,
                    cancelable: true,
                  }),
            );
          },
          [kind, name, content],
        ),
      chips = page.locator(".ai-file-chip"),
      waitChips = (count) =>
        page.waitForFunction(
          (count) =>
            document.querySelectorAll(".ai-file-chip").length === count,
          count,
        );
    await give("drop", "IMG_1.HEIC", "\0\0\0\x18ftypheic\0");
    await waitChips(1);
    await give("paste", "заметка.txt", "Купить краску");
    await waitChips(2);
    request = await send("Что тут?", { message: "Заметка", changes: [] });
    assert.equal(request.files[1].text, "Купить краску");
    assert.match(
      await page.locator("#ai-files-note").textContent(),
      say(/HEIC не читается.*JPG: IMG_1/, /HEIC photos.*JPG: IMG_1/),
    );
    await chips.first().locator("button").click();
    await send("Ещё раз", { message: "Да", changes: [] });
    assert.match(
      await page.locator("#ai-files-note").textContent(),
      say(/уйдут и со следующим/, /next message too/),
    );
    await page.screenshot({ path: `${out}/given-${language}.png` });
    await chips.first().locator("button").click();
    // With the chat closed, dropped files open it.
    await page.evaluate(() =>
      document.querySelector("#ai-dialog .close").click(),
    );
    await page.evaluate(() => {
      const files = new DataTransfer();
      files.items.add(new File(["a"], "дом.txt"));
      document.body.dispatchEvent(
        new DragEvent("drop", {
          dataTransfer: files,
          bubbles: true,
          cancelable: true,
        }),
      );
    });
    await waitChips(1);
    assert.equal(await page.locator("#ai-dialog").isVisible(), true);
    if (language === "en")
      assert.doesNotMatch(
        await page.evaluate(() => {
          const copy = document.querySelector("#ai-chat-view").cloneNode(true);
          for (const node of copy.querySelectorAll("[data-user-content]"))
            node.remove();
          return copy.textContent;
        }),
        /[А-Яа-яЁё]{3,}/,
      );
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.ok(wide <= 0, "no sideways scroll");
    await context.close();
  }
  assert.deepEqual(errors, []);
  console.log("Files in the conversation: passed");
} finally {
  await browser.close();
}

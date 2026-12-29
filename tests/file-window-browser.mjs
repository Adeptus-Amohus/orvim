import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";

// The file window of the installed app, on Windows and on Android. It must offer
// every file the app can read, keep the name of the file, and pass the contents
// on untouched. The system behind it is imitated: `system` holds its answers.
const out = process.env.PROJECT_QA_DIR || ".artifacts/file-window-check";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || undefined,
});
const errors = [];
const font = [
  ...fs.readFileSync("src/assets/fonts/libron/Libron-Regular.woff2"),
];

async function open(android) {
  const context = await browser.newContext({
    viewport: android
      ? { width: 390, height: 800 }
      : { width: 1280, height: 900 },
    hasTouch: android,
    isMobile: android,
    userAgent: android
      ? "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36"
      : "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("http://127.0.0.1:5180/tests/browser-harness.html");
  await page.waitForFunction(() => Boolean(window.testRuntime));
  await page.evaluate((font) => {
    window.testServices.persist = () => {};
    const snapshot = JSON.parse(JSON.stringify(window.testRuntime.snapshot()));
    Object.assign(snapshot.data, {
      languageMode: "ru",
      activePage: "archive",
      archiveCategories: ["Фильмы"],
      archiveItems: [],
      nextId: 1000,
    });
    window.testRuntime.applyRemote(snapshot);
    const picture = async (type) => {
      const canvas = document.createElement("canvas");
      canvas.width = 600;
      canvas.height = 900;
      const context = canvas.getContext("2d");
      context.fillStyle = "#1565c0";
      context.fillRect(0, 0, 600, 900);
      const blob = await new Promise((done) => canvas.toBlob(done, type));
      return blob.arrayBuffer();
    };
    const system = (window.system = { asked: [], path: null });
    window.contents = {
      webp: () => picture("image/webp"),
      // A real picture made heavier than the former limit of 10 MB.
      heavy: async () => {
        const start = new Uint8Array(await picture("image/png")),
          bytes = new Uint8Array(12 * 1024 * 1024);
        bytes.set(start);
        return bytes.buffer;
      },
      tooHeavy: () => new ArrayBuffer(41 * 1024 * 1024),
      drawing: () =>
        new TextEncoder().encode(
          '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" width="300" height="450"><rect width="300" height="450" fill="#c62828"/></svg>',
        ).buffer,
      page: () => new TextEncoder().encode("<!doctype html><p>404</p>").buffer,
      pdf: () => new TextEncoder().encode("%PDF-1.4 test").buffer,
      tooLong: () => new ArrayBuffer(6 * 1024 * 1024),
      font: () => new Uint8Array(font).buffer,
    };
    window.isTauri = true;
    window.__TAURI_INTERNALS__ = {
      invoke: async (command, args, options) => {
        if (/^plugin:dialog.(open|save)$/.test(command)) {
          system.asked.push(args.options);
          return system.path;
        }
        // Files of records are read and written by the core, outside the page.
        if (command === "file_action") {
          const { path, hash } = args.args;
          if (path !== system.path) throw Error("another file: " + command);
          if (args.operation === "add") {
            const size = (await window.contents[system.look]()).byteLength;
            system.kept = "ab".repeat(32);
            return {
              hash: size === 13 ? system.kept : "cd".repeat(32),
              size,
              new: true,
            };
          }
          if (args.operation === "save") {
            system.written = [path, hash];
            return { saved: true };
          }
          if (args.operation === "openCopy") return { content: null };
        }
        if (command === "plugin:fs|write_file") {
          system.written = [
            decodeURIComponent(options.headers.path),
            new TextDecoder().decode(args),
          ];
          return null;
        }
        // Android writes a file in parts: a large one sent whole is lost there.
        if (command === "plugin:fs|open" && args.options.write) {
          if (!args.options.create || !args.options.truncate)
            throw Error("the old end of the file would stay");
          system.written = [args.path, ""];
          return 7;
        }
        if (command === "plugin:fs|write" && args.rid === 7) {
          system.written[1] += new TextDecoder().decode(args.data);
          return args.data.length;
        }
        if (command === "plugin:resources|close") return null;
        if (args.path !== system.path) throw Error("another file: " + command);
        if (command === "plugin:fs|read_file")
          return window.contents[system.look]();
        if (command === "plugin:path|basename") {
          if (!system.name) throw Error("no name");
          return system.name;
        }
        throw Error("unexpected " + command);
      },
    };
  }, font);
  return page;
}
/** Presses a button that opens the file window; the person chooses this file. */
async function choose(page, button, path, look, name = "") {
  await page.evaluate(
    ([path, look, name]) =>
      Object.assign(window.system, { path, look, name, asked: [] }),
    [path, look, name],
  );
  await page.evaluate(
    (selector) => document.querySelector(selector).click(),
    button,
  );
  await page.waitForFunction(() => window.system.asked.length === 1);
  return page.evaluate(() => window.system.asked[0]);
}
const cover = async (page) => {
  await page.waitForFunction(
    () =>
      !document.querySelector('#archive-item-form button[type="submit"]')
        .disabled &&
      (!document.querySelector("#archive-cover-preview").hidden ||
        !document.querySelector("#archive-cover-error").hidden),
  );
  return page.evaluate(async () => {
    const preview = document.querySelector("#archive-cover-preview"),
      error = document.querySelector("#archive-cover-error");
    if (!preview.hidden) await preview.decode();
    return [
      error.hidden ? "" : error.textContent,
      preview.hidden ? "" : preview.naturalWidth + "x" + preview.naturalHeight,
    ];
  });
};

try {
  for (const android of [true, false]) {
    const page = await open(android),
      at = (name) =>
        android
          ? "content://com.android.providers.downloads.documents/document/msf%3A31"
          : "C:\\Users\\Анна\\Загрузки\\" + name;
    await page.evaluate(() =>
      document.querySelector("#archive-item-add").click(),
    );

    // Covers: any picture up to 40 MB, as the window itself promises.
    for (const [name, look, size] of [
      ["постер.webp", "webp", "600x900"],
      ["скан.png", "heavy", "600x900"],
      ["рисунок.svg", "drawing", "683x1024"],
    ]) {
      const asked = await choose(
        page,
        "#archive-cover-choose",
        at(name),
        look,
        name,
      );
      assert.equal(asked.pickerMode, "image", "phones offer every picture");
      assert.equal(asked.filters[0].name, "Картинки");
      for (const kind of ["jpg", "jpeg", "png", "webp", "avif", "gif", "bmp"])
        assert.ok(asked.filters[0].extensions.includes(kind), kind);
      assert.deepEqual(await cover(page), ["", size], name);
      await page.evaluate(() =>
        document.querySelector("#archive-cover-remove").click(),
      );
    }
    for (const [name, look, text] of [
      ["скан.png", "tooHeavy", /больше 40 МБ/],
      ["страница.jpg", "page", /открыть не получилось/],
    ]) {
      await choose(page, "#archive-cover-choose", at(name), look, name);
      assert.match((await cover(page))[0], text);
    }
    // The person closed the window without a choice: nothing happens.
    await page.evaluate(() =>
      document.querySelector("#archive-cover-remove").click(),
    );
    await choose(page, "#archive-cover-choose", null, "webp");
    await page.waitForTimeout(60);
    assert.equal(await page.locator("#archive-cover-error").isHidden(), true);

    // Documents keep the name that the person knows. The parts stay open here,
    // so that the page notices a button without its icon.
    await page.evaluate(() => {
      for (const part of document.querySelectorAll(
        "#archive-item-dialog details",
      ))
        part.open = true;
    });
    const asked = await choose(
      page,
      "#db-file-add",
      at("Договор аренды.pdf"),
      "pdf",
      "Договор аренды.pdf",
    );
    assert.equal(asked.filters, undefined, "every file is offered");
    assert.equal(asked.multiple, true);
    await page.locator(".db-file-row").waitFor({ state: "attached" });
    assert.equal(
      await page.locator(".db-file-row span").first().textContent(),
      "Договор аренды.pdf",
    );
    assert.equal(
      await page.locator(".db-file-row button svg").count(),
      1,
      "the button that removes the file has its icon",
    );
    assert.equal(
      await page.locator(".db-file-row small").first().textContent(),
      "1\u00a0КБ",
    );
    await choose(page, "#db-file-add", at("игра.exe"), "page", "игра.exe");
    await page.waitForFunction(() =>
      /Программы и скрипты/.test(
        document.querySelector("#db-file-error").textContent,
      ),
    );
    if (!android) {
      // The system did not tell the name: the end of the path is the name.
      await choose(page, "#db-file-add", at("смета.txt"), "tooLong");
      await page.waitForFunction(
        () => document.querySelectorAll(".db-file-row").length === 2,
      );
      assert.equal(
        await page.locator(".db-file-row span").nth(1).textContent(),
        "смета.txt",
      );
    }
    await page.locator("#archive-item-name").fill("Запись с файлом");
    await page.evaluate(() =>
      document
        .querySelector('#archive-item-form button[type="submit"]')
        .click(),
    );
    await page.waitForFunction(
      () => document.querySelector("#archive-item-dialog").hidden,
    );
    assert.deepEqual(
      await page.evaluate(() => {
        const file =
          window.testRuntime.snapshot().data.archiveItems[0].attachments[0];
        return [file.name, file.size, file.hash, file.data];
      }),
      ["Договор аренды.pdf", 13, "ab".repeat(32), undefined],
    );

    // The document comes back untouched, and the person is told about it.
    await page.evaluate(async () => {
      const native = await import("/src/features/workspace/native.ts");
      window.testServices.saveAttachment = native.saveAttachment;
      document.querySelector(".db-card .archive-cover").click();
    });
    const notice = page.locator(".global-notice");
    const wanted = await choose(page, ".db-file-download", null, "pdf");
    assert.equal(wanted.defaultPath, "Договор аренды.pdf");
    assert.deepEqual(wanted.filters, [{ name: "PDF", extensions: ["pdf"] }]);
    await page.waitForTimeout(60);
    assert.equal(await notice.isVisible(), false, "nothing was saved");
    await choose(page, ".db-file-download", at("копия.pdf"), "pdf");
    await notice.waitFor();
    assert.match(
      await notice.textContent(),
      /^Файл сохранён: Договор аренды\.pdf/,
    );
    assert.deepEqual(await page.evaluate(() => window.system.written), [
      at("копия.pdf"),
      "ab".repeat(32),
    ]);

    // A font of one's own.
    const fonts = await choose(
      page,
      "#custom-font-file",
      at("Libron.woff2"),
      "font",
      "Libron.woff2",
    );
    assert.deepEqual(fonts.filters[0].extensions.slice(0, 4), [
      "ttf",
      "otf",
      "woff",
      "woff2",
    ]);
    await page.waitForFunction(() =>
      document.querySelector("#font-select").value.startsWith("custom-"),
    );

    // A backup: a messenger may have dropped the type of the file.
    const backup = await choose(page, "#backup-file", null, "page");
    assert.deepEqual(
      backup.filters[0].extensions,
      android ? ["json", "text/plain", "application/octet-stream"] : ["json"],
    );
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("file window: ok");
} finally {
  await browser.close();
}
